import type { AimpEnvelope, CommitmentState, TaskProjection } from "./types.ts";
import { validateEnvelope } from "./validate.ts";

/**
 * Simplified commitment projector for demos.
 * Only a Core-L2 subset of transitions from the design spec.
 * Discussion messages (chat/inform/progress) NEVER change task state.
 * This sample does NOT implement sequencing/verdict checks; a real gateway MUST
 * feed only sequenced effective events. Unsupported transitions are rejected.
 */

type Transition = {
  from: CommitmentState | "*new*" | CommitmentState[];
  act: string;
  to: CommitmentState;
  note?: string;
};

const TRANSITIONS: Transition[] = [
  { from: "*new*", act: "request", to: "proposed" },
  { from: "*new*", act: "propose", to: "proposed" },
  { from: "*new*", act: "delegate", to: "proposed" },
  { from: "proposed", act: "counter", to: "proposed" },
  { from: "proposed", act: "accept", to: "committed" },  // only when the sequencer verdict is direct (default for principal accept)
  { from: "proposed", act: "reject", to: "declined" },
  { from: "pending_activation", act: "sys.activated", to: "committed" },
  { from: "committed", act: "sys.epoch", to: "working" },
  { from: "working", act: "deliver", to: "delivered" },
  { from: "working", act: "escalate", to: "blocked" },
  { from: "committed", act: "escalate", to: "blocked" },
  { from: "delivered", act: "escalate", to: "blocked" },
  { from: "delivered", act: "review", to: "accepted" }, // only when decision=pass; see special-case below
  { from: "committed", act: "cancel", to: "cancelled" },
  { from: "working", act: "cancel", to: "cancelled" },
  { from: "blocked", act: "cancel", to: "cancelled" },
];

function matchesFrom(from: Transition["from"], state: CommitmentState | undefined): boolean {
  if (from === "*new*") return state === undefined;
  if (Array.isArray(from)) return state !== undefined && from.includes(state);
  return state === from;
}

export class TaskStore {
  private tasks = new Map<string, TaskProjection>();
  private now: () => Date;

  constructor(opts?: { now?: () => Date }) {
    this.now = opts?.now ?? (() => new Date());
  }

  get(task_ref: string): TaskProjection | undefined {
    const t = this.tasks.get(task_ref);
    return t ? structuredClone(t) : undefined;
  }

  /** Apply an effective sequenced event. Returns false if no effect. */
  apply(
    msg: AimpEnvelope,
    verdict?: { activation?: "direct" | "pending" },
  ): { applied: boolean; reason: string; task?: TaskProjection } {
    // apply() projects already-sequenced effective events: do not re-judge exp against wall clock (§7.5).
    // Admission-time exp checks belong to the gateway / ApprovalGate (checkExp defaults to true there).
    const v = validateEnvelope(msg, { now: this.now, checkExp: false });
    if (!v.ok) return { applied: false, reason: "invalid envelope: " + v.errors.join("; ") };
    if (v.kind === "discussion") {
      return { applied: false, reason: "discussion messages create no obligations" };
    }
    if (v.kind === "authorization") {
      return { applied: false, reason: "approve does not migrate commitment state (auth gate only)" };
    }

    // §13.7: peer MUST NOT create approval effect; peer accept must not enter committed.
    // A structured peer accept may enter pending_activation as a candidate (§13.5 / §18).
    if (msg.act === "approve" && msg.source_level === "peer") {
      return {
        applied: false,
        reason: "source_level peer inference MUST NOT create approval effect",
      };
    }
    if (msg.act === "accept" && msg.source_level === "peer" && verdict?.activation === "direct") {
      return {
        applied: false,
        reason: "source_level peer accept MUST NOT enter committed; it may only become a pending_activation candidate (§13.5, §13.7)",
      };
    }

    // This sample is a Core-L2 subset; Core-L2 has no in-protocol settlement (§17.4, §10.1 row 25 is L/S only).
    if (msg.act === "sys.settled") {
      return { applied: false, reason: "sys.settled is not supported by the Core-L2 sample; settlement requires an L3 or Sandbox-Settlement profile (§17.4)" };
    }
    // §8.2: sys.activated is produced by the source-thread sequencer, not by peer/agent self-report.
    const sequencerActs = new Set(["sys.activated", "sys.epoch", "sys.lease_renewed"]);
    if (sequencerActs.has(msg.act)) {
      if (typeof msg.from !== "string" || !msg.from || !msg.from.startsWith("system://")) {
        return {
          applied: false,
          reason: msg.act + " must be produced by the source-thread sequencer (from must be a non-empty system:// string) (§8.1, §8.2)",
        };
      }
    }

    const task_ref = msg.task_ref;
    if (!task_ref) return { applied: false, reason: "missing task_ref" };

    const current = this.tasks.get(task_ref);
    const act = msg.act as string;

    // Special-case review decision: only explicit pass/rework; unknown decisions are rejected
    if (act === "review") {
      if (current?.state !== "delivered") {
        return { applied: false, reason: `illegal or unsupported transition: ${current?.state ?? "(none)"} + review` };
      }
      const decision = (msg.payload as { decision?: string } | undefined)?.decision;
      if (decision === "rework") {
        const next: TaskProjection = {
          ...current,
          state: "working",
          previous_state: "delivered",
          events: [...current.events, msg.id],
        };
        this.tasks.set(task_ref, next);
        return { applied: true, reason: "review rework → working", task: structuredClone(next) };
      }
      if (decision === "pass") {
        const next: TaskProjection = {
          ...current,
          state: "accepted",
          previous_state: "delivered",
          events: [...current.events, msg.id],
        };
        this.tasks.set(task_ref, next);
        return { applied: true, reason: "review pass → accepted", task: structuredClone(next) };
      }
      return {
        applied: false,
        reason: `unsupported review decision: ${decision} (sample projector only accepts pass|rework)`,
      };
    }

    // resume restores previous_state when available (spec §10.1); sample refuses if unknown
    if (act === "resume") {
      if (current?.state !== "blocked") {
        return { applied: false, reason: `illegal or unsupported transition: ${current?.state ?? "(none)"} + resume` };
      }
      const restore = current.previous_state;
      if (!restore) {
        return { applied: false, reason: "resume requires previous_state; sample will not invent committed" };
      }
      const next: TaskProjection = {
        ...current,
        state: restore,
        previous_state: "blocked",
        events: [...current.events, msg.id],
      };
      this.tasks.set(task_ref, next);
      return { applied: true, reason: "resume → previous_state " + restore, task: structuredClone(next) };
    }

    // §10.1: accept is either direct → committed or → pending_activation.
    // The branch is the sequencer's verdict, passed as a separate input; it is never a payload field,
    // and the sender cannot choose it. Default: principal accept → direct; peer accept → pending candidate.
    if (act === "accept") {
      const branch = verdict?.activation ?? (msg.source_level === "principal" ? "direct" : "pending");
      if (branch !== "direct" && branch !== "pending") {
        return { applied: false, reason: 'verdict.activation must be "direct" or "pending" (§10.1)' };
      }
      if (current?.state !== "proposed") {
        return { applied: false, reason: "illegal or unsupported transition: " + (current?.state ?? "(none)") + " + accept" };
      }
      if (branch === "pending") {
        const next: TaskProjection = {
          task_ref,
          state: "pending_activation",
          terms_hash: (msg.payload as { terms_hash?: string } | undefined)?.terms_hash ?? current?.terms_hash,
          assignee: current?.assignee,
          previous_state: current?.state,
          events: [...(current?.events ?? []), msg.id],
        };
        this.tasks.set(task_ref, next);
        return { applied: true, reason: "proposed → pending_activation (accept requires receipt)", task: structuredClone(next) };
      }
      // branch === "direct": fall through to TRANSITIONS → committed
    }

    const tr = TRANSITIONS.find((t) => t.act === act && matchesFrom(t.from, current?.state));
    if (!tr) {
      return {
        applied: false,
        reason: `illegal or unsupported transition: ${current?.state ?? "(none)"} + ${act}`,
      };
    }

    // draft deliver does not migrate
    if (act === "deliver" && (msg.payload as { draft?: unknown } | undefined)?.draft !== false) {
      return { applied: false, reason: "deliver{draft:true} registers approval object only; no state migration" };
    }

    // Only acts that register terms_hash may update the projected terms (§8.2 / §10.1).
    // Generic transitions such as sys.epoch MUST NOT overwrite locked commitment terms.
    const termsCarrying = new Set(["request", "propose", "delegate", "counter", "accept"]);
    const payloadTerms = (msg.payload as { terms_hash?: string } | undefined)?.terms_hash;
    const nextTerms =
      termsCarrying.has(act) && typeof payloadTerms === "string" && payloadTerms.length > 0
        ? payloadTerms
        : current?.terms_hash;
    const next: TaskProjection = {
      task_ref,
      state: tr.to,
      terms_hash: nextTerms,
      assignee:
        current?.assignee ??
        (["request", "propose", "delegate"].includes(act) ? (msg.payload as { assignee?: string } | undefined)?.assignee : undefined),
      previous_state: current?.state,
      events: [...(current?.events ?? []), msg.id],
    };
    this.tasks.set(task_ref, next);
    return { applied: true, reason: (current?.state ?? "(new)") + " → " + tr.to, task: structuredClone(next) };
  }
}
