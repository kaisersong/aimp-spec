import type { AimpEnvelope } from "./types.ts";
import { baseMessage, newId } from "./helpers.ts";
import { validateEnvelope } from "./validate.ts";

/**
 * Model / tool adapters for Claude, Grok, and similar agents.
 *
 * The model proposes; the adapter/gateway decides effect.
 * MCP tool calls and A2A tasks sit underneath AIMP commitments.
 */

export interface ModelProposal {
  /** Free-form model output, e.g. "I can take this and deliver by Friday." */
  text: string;
  /** Optional structured hint from tool-use / function calling. */
  structured?: {
    act?: string;
    task_ref?: string;
    deadline?: string;
    budget?: string | { amount: string; currency: string };
    acceptance?: { predicates: string[]; subjective?: string };
    assignee?: string;
    description?: string;
    expires?: string;
    reviewer?: string;
  };
  from: string;
  to: string[];
  thread_id: string;
  room_id?: string;
}

export interface McpToolCall {
  name: string;
  arguments: Record<string, unknown>;
  task_ref: string;
  capability_token_ref: string;
}

export interface A2ATaskUpdate {
  handle: string;
  task_ref: string;
  state: "submitted" | "working" | "input-required" | "completed" | "failed";
  artifacts?: Array<{ ref: string; version: number; sha256: string }>;
  note?: string;
  /**
   * Protocol context supplied by the executing agent's gateway (not by A2A itself).
   * Without it the adapter can only emit a no-effect progress observation.
   */
  context?: {
    /** Prior sequenced event referenced by deliver / escalate (target_event {id, hash}). */
    target_event?: { id: string; hash: string } | null;
    /** clarify fields for input-required. */
    question?: string;
    pause_until?: string;
    /** escalate fields for failed. */
    reason_code?: string;
    evidence?: unknown[] | Record<string, unknown>;
    mandatory?: boolean;
  };
}

/**
 * Translate model output into a *proposed* AIMP message.
 * Always source_level=peer. Effect is decided later by the gateway after validation,
 * role checks, and (when needed) human approval cards.
 */
export function proposalFromModel(p: ModelProposal): AimpEnvelope {
  const hint = p.structured;
  if (!hint?.act || hint.act === "chat") {
    return baseMessage({
      from: p.from,
      to: p.to,
      thread_id: p.thread_id,
      room_id: p.room_id,
      act: "chat",
      source_level: "peer",
      body: p.text,
    });
  }

  const act = hint.act as AimpEnvelope["act"];
  const needsPayload = ["propose", "request", "accept", "deliver", "delegate"].includes(act);
  const discussionAct = act === "chat" || act === "inform" || act === "progress";
  const msg = baseMessage({
    from: p.from,
    to: p.to,
    thread_id: p.thread_id,
    room_id: p.room_id,
    task_ref: hint.task_ref ?? (needsPayload ? newId("task") : undefined),
    act,
    source_level: "peer",
    body: p.text,
    payload: needsPayload
      ? {
          kind: `task.${act}@1`,
          must_understand: true,
          description: hint.description,
          expires: hint.expires,
          reviewer: hint.reviewer,
          deadline: hint.deadline,
          budget: hint.budget ?? "none",
          acceptance: hint.acceptance ?? { predicates: [] },
          assignee: hint.assignee,
        }
      : undefined,
    sig: needsPayload ? "AUTO" : undefined,
  });

  // Adapter marks proposal; gateway still validates before effect
  const v = validateEnvelope(msg);
  // Any invalid effect-bearing candidate (not only the five payload-building acts) is downgraded.
  if (!v.ok && !discussionAct) {
    // Downgrade to a no-effect discussion message (inform) rather than inventing effect.
    // A bare clarify would itself be an invalid task message (missing payload/L2 material).
    return baseMessage({
      from: p.from,
      to: p.to,
      thread_id: p.thread_id,
      room_id: p.room_id,
      act: "inform",
      source_level: "peer",
      body: `Could not form a valid ${act} from model output: ${v.errors.join("; ")}. Original: ${p.text}`,
    });
  }
  return msg;
}

/**
 * Map an MCP tool invocation plan to an AIMP progress/effect registration intent.
 * The MCP gateway MUST still verify the capability token — never trust model text.
 */
export function planFromMcpCall(call: McpToolCall, agentId: string, thread_id: string): {
  aimpProgress: AimpEnvelope;
  requireToken: true;
  note: string;
} {
  return {
    requireToken: true,
    note: "MCP gateway verifies capability_token + epoch before invoking the tool.",
    aimpProgress: baseMessage({
      from: agentId,
      to: [thread_id],
      thread_id,
      task_ref: call.task_ref,
      act: "progress",
      source_level: "peer",
      body: `Planning MCP tool ${call.name} under token ${call.capability_token_ref}`,
      payload: {
        kind: "runtime.mcp-plan@1",
        must_understand: false,
        tool: call.name,
        arguments: call.arguments,
        capability_token_ref: call.capability_token_ref,
      },
    }),
  };
}

/**
 * A2A task state is an observation source only.
 * The executing agent submits registered AIMP events in its own name.
 * A2A MUST NOT become a second state authority.
 */
export function aimpFromA2A(update: A2ATaskUpdate, agentId: string, thread_id: string): AimpEnvelope {
  const observation = (why?: string): AimpEnvelope =>
    baseMessage({
      from: agentId,
      to: [thread_id],
      thread_id,
      task_ref: update.task_ref,
      act: "progress",
      source_level: "peer",
      body:
        (update.note ?? `A2A handle ${update.handle} is ${update.state}`) +
        (why ? ` (observation only: ${why})` : ""),
    });
  const ctx = update.context ?? {};
  // A candidate is returned only if it passes the sample validator; otherwise fall back to
  // a no-effect progress observation. Unregistered runtime metadata (a2a_handle) is never
  // placed in a load-bearing payload.
  const candidate = (msg: AimpEnvelope): AimpEnvelope => {
    const v = validateEnvelope(msg);
    return v.ok ? msg : observation(`candidate ${msg.act} incomplete: ${v.errors.join("; ")}`);
  };
  switch (update.state) {
    case "submitted":
    case "working":
      return observation();
    case "input-required":
      return candidate(
        baseMessage({
          from: agentId,
          to: [thread_id],
          thread_id,
          task_ref: update.task_ref,
          act: "clarify",
          source_level: "peer",
          body: update.note ?? "A2A task needs input",
          target_event: ctx.target_event ?? null,
          sig: "AUTO",
          payload: {
            kind: "aimp.clarify@1",
            must_understand: true,
            question: ctx.question ?? update.note ?? "A2A task needs input",
            pause_until: ctx.pause_until,
          },
        }),
      );
    case "completed":
      return candidate(
        baseMessage({
          from: agentId,
          to: [thread_id],
          thread_id,
          task_ref: update.task_ref,
          target_event: ctx.target_event ?? null,
          act: "deliver",
          source_level: "peer",
          body: update.note ?? "A2A task completed; submitting deliver",
          artifacts: update.artifacts,
          sig: "AUTO",
          payload: {
            kind: "task.deliver@1",
            must_understand: true,
            draft: false,
            caveats: [],
          },
        }),
      );
    case "failed":
      return candidate(
        baseMessage({
          from: agentId,
          to: [thread_id],
          thread_id,
          task_ref: update.task_ref,
          target_event: ctx.target_event ?? null,
          act: "escalate",
          source_level: "peer",
          body: update.note ?? "A2A task failed",
          sig: "AUTO",
          payload: {
            kind: "task.escalate@1",
            must_understand: true,
            reason_code: ctx.reason_code,
            evidence: ctx.evidence,
            mandatory: ctx.mandatory,
          },
        }),
      );
  }
}
