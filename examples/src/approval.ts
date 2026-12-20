import type {
  AimpEnvelope,
  ApprovalCard,
  ApprovalObject,
  EffectDecision,
} from "./types.ts";
import { approvalObjectHash } from "./hash.ts";
import { validateEnvelope } from "./validate.ts";

/**
 * Approval-card gate.
 *
 * Rule (design principle): chat text like "approved" / "ok" / "yes", emoji reactions,
 * or an agent claiming the human approved MUST NOT authorize anything.
 *
 * Only a structured approve event bound to the hash of the displayed approval object,
 * produced by a trusted client's human-operated control (or a principal-signed record),
 * can grant effect. Queue overflow MUST NOT auto-approve.
 *
 * Sample success returns effect "card_ack": the interactive card was consumed as a demo
 * acknowledgement only. Core-L2 has no protocol-effective approve (§8.2 / §17.4); this is
 * NOT authorization_grant and does NOT replace §14.1 capability-token verification.
 */

const TEXTUAL_APPROVAL_PATTERNS = [
  /^approved!?$/i,
  /^approve$/i,
  /^lgtm$/i,
  /^(ok|okay|yes|yep|yeah|sure|go ahead|ship it)!?$/i,
  /^👍+$/,
  /^✅+$/,
  /^(同意|好的|通过|批准|没问题)!?$/,
];

export function looksLikeTextualApproval(body: string): boolean {
  const t = body.trim();
  return TEXTUAL_APPROVAL_PATTERNS.some((re) => re.test(t));
}

export class ApprovalGate {
  private cards = new Map<string, ApprovalCard>();
  private consumedApproveIds = new Set<string>();
  private attentionBudget: number;
  private pendingCount = 0;
  private now: () => Date;

  constructor(opts?: { attentionBudget?: number; now?: () => Date }) {
    this.attentionBudget = opts?.attentionBudget ?? 20;
    this.now = opts?.now ?? (() => new Date());
  }

  /**
   * Register an approval request card bound to a canonical object hash.
   * The approval object is deep-cloned and sealed inside the gate; getCard returns copies only.
   * binding.thread_id and binding.request_intent_hash are required so approve can re-bind the request.
   */
  registerRequest(
    approval_object: ApprovalObject,
    exp: string,
    request_id: string,
    binding: { thread_id: string; request_intent_hash: string },
  ): ApprovalCard {
    if (this.cards.has(request_id)) {
      throw new Error("request_id already registered; re-registration would reset single-use state");
    }
    if (!binding?.thread_id || !binding?.request_intent_hash) {
      throw new Error("registerRequest requires binding.thread_id and binding.request_intent_hash");
    }
    if (this.pendingCount >= this.attentionBudget) {
      throw new Error(
        "attention budget overflow: queue or merge only; MUST NOT auto-approve",
      );
    }
    const snapshot = structuredClone(approval_object);
    const object_hash = approvalObjectHash(snapshot);
    const card: ApprovalCard = {
      request_id,
      approval_object: snapshot,
      object_hash,
      exp,
      mode: "interactive",
      consumed: false,
      thread_id: binding.thread_id,
      request_intent_hash: binding.request_intent_hash,
    };
    this.cards.set(request_id, card);
    this.pendingCount += 1;
    return this.cloneCard(card);
  }

  /** Returns a deep copy so callers cannot mutate the sealed card or its approval object. */
  getCard(request_id: string): ApprovalCard | undefined {
    const card = this.cards.get(request_id);
    return card ? this.cloneCard(card) : undefined;
  }

  private cloneCard(card: ApprovalCard): ApprovalCard {
    return {
      request_id: card.request_id,
      approval_object: structuredClone(card.approval_object),
      object_hash: card.object_hash,
      exp: card.exp,
      mode: card.mode,
      consumed: card.consumed,
      thread_id: card.thread_id,
      request_intent_hash: card.request_intent_hash,
    };
  }

  /**
   * Attempt to authorize an action.
   * Pass either a structured approve envelope, or raw chat text (which will be rejected).
   */
  tryAuthorize(input: {
    approveMessage?: AimpEnvelope;
    chatText?: string;
    executionObjectHash: string;
    request_id: string;
  }): EffectDecision {
    if (input.chatText !== undefined && !input.approveMessage) {
      if (looksLikeTextualApproval(input.chatText)) {
        return {
          ok: false,
          code: "TEXTUAL_APPROVAL_REJECTED",
          reason:
            'Chat text such as "approved"/"ok"/"yes" or emoji reactions MUST NOT authorize. Use an approval card.',
        };
      }
      return {
        ok: false,
        code: "NO_APPROVAL_CARD",
        reason: "No structured approve event; natural language alone cannot authorize.",
      };
    }

    const msg = input.approveMessage;
    if (!msg) {
      return { ok: false, code: "NO_APPROVAL_CARD", reason: "Missing approve message." };
    }

    const v = validateEnvelope(msg, { now: () => this.now(), checkExp: true });
    if (!v.ok) {
      return { ok: false, code: "INVALID_ENVELOPE", reason: v.errors.join("; ") };
    }
    if (msg.act !== "approve") {
      return { ok: false, code: "WRONG_ACT", reason: "act=" + msg.act + "; expected approve" };
    }

    if (msg.source_level !== "principal") {
      return {
        ok: false,
        code: "PEER_INFERENCE_REJECTED",
        reason:
          "Natural-language inference by an agent/bot is source_level peer and MUST NOT create approval. Only a trusted client's human-operated control, or a principal-signed record, can.",
      };
    }

    const card = this.cards.get(input.request_id);
    if (!card) {
      return { ok: false, code: "UNKNOWN_REQUEST", reason: "No approval card for request_id." };
    }
    if (card.consumed) {
      return { ok: false, code: "ALREADY_CONSUMED", reason: "Approval is single-use and already consumed." };
    }
    const cardExpMs = Date.parse(card.exp);
    if (!Number.isFinite(cardExpMs) || cardExpMs <= this.now().getTime()) {
      return { ok: false, code: "EXPIRED", reason: "Approval card exp missing/invalid/expired." };
    }
    const approveExpMs = msg.exp ? Date.parse(msg.exp) : NaN;
    if (!Number.isFinite(approveExpMs) || approveExpMs <= this.now().getTime()) {
      return { ok: false, code: "APPROVE_EXPIRED", reason: "approve envelope exp missing/invalid/expired." };
    }
    if (this.consumedApproveIds.has(msg.id)) {
      return { ok: false, code: "APPROVE_REPLAY", reason: "This approve message id was already consumed." };
    }

    const payload = msg.payload as
      | ({ object_hash?: string; schema_version?: string; mode?: string } & Record<string, unknown>)
      | undefined;
    if (!payload?.mode || (payload.mode !== "interactive" && payload.mode !== "standing")) {
      return { ok: false, code: "MODE_REQUIRED", reason: "approve.payload.mode must be interactive or standing." };
    }
    if (payload.mode !== "interactive") {
      return {
        ok: false,
        code: "STANDING_NOT_SUPPORTED",
        reason: "sample approval gate supports mode=interactive only; standing authorization is not verified by this sample.",
      };
    }
    if (card.mode !== "interactive") {
      return { ok: false, code: "MODE_MISMATCH", reason: "approval card mode is not interactive." };
    }
    if (!payload.schema_version) {
      return { ok: false, code: "SCHEMA_REQUIRED", reason: "approve.payload.schema_version is required." };
    }
    if (payload.schema_version !== card.approval_object.schema_version) {
      return {
        ok: false,
        code: "SCHEMA_MISMATCH",
        reason: "approve.payload.schema_version must match the rendered approval object schema.",
      };
    }
    const boundHash = payload.object_hash;
    if (!boundHash || boundHash !== card.object_hash) {
      return {
        ok: false,
        code: "HASH_MISMATCH_CARD",
        reason: "approve.payload.object_hash must equal the displayed approval-object hash.",
      };
    }
    const targetId =
      msg.target_event && typeof msg.target_event === "object"
        ? (msg.target_event as { id?: string }).id
        : undefined;
    if (!targetId) {
      return {
        ok: false,
        code: "TARGET_EVENT_REQUIRED",
        reason: "approve must include target_event.id bound to the approval request / card id.",
      };
    }
    if ("request_id" in payload) {
      return {
        ok: false,
        code: "UNREGISTERED_PAYLOAD_FIELD",
        reason: "payload.request_id is not a registered field of aimp.approve@1 (§8.2); bind the request via target_event.",
      };
    }
    if (targetId !== input.request_id) {
      return {
        ok: false,
        code: "REQUEST_MISMATCH",
        reason: "approve.target_event.id must identify the approval request card being consumed.",
      };
    }
    if (card.approval_object.task_ref) {
      if (!msg.task_ref || msg.task_ref !== card.approval_object.task_ref) {
        return { ok: false, code: "TASK_MISMATCH", reason: "approve.task_ref must match the card task_ref." };
      }
    }
    if (!msg.thread_id) {
      return { ok: false, code: "THREAD_REQUIRED", reason: "approve.thread_id required." };
    }
    if (msg.thread_id !== card.thread_id) {
      return {
        ok: false,
        code: "THREAD_MISMATCH",
        reason: "approve.thread_id must match the thread that registered the approval card.",
      };
    }
    const te = msg.target_event as { id?: string; hash?: string } | null | undefined;
    if (!te?.hash || te.hash !== card.request_intent_hash) {
      return {
        ok: false,
        code: "REQUEST_HASH_MISMATCH",
        reason: "approve.target_event.hash must equal the registered request intent hash.",
      };
    }
    if (input.executionObjectHash !== card.object_hash) {
      return {
        ok: false,
        code: "HASH_MISMATCH_EXECUTION",
        reason: "Execution object was substituted after approval; re-approval required.",
      };
    }

    const sealed = card.approval_object;
    const l3Actions = new Set(["send", "pay"]);
    const crossDomain =
      sealed.constraints?.cross_domain === true ||
      sealed.constraints?.cross_trust_domain === true ||
      sealed.constraints?.cross_trust_domain_delegation === true;
    // §9.2(a): any funded spend (amount not "none") must escalate even if action_type is execute/write.
    const funded =
      sealed.amount !== "none" &&
      sealed.amount !== undefined &&
      sealed.amount !== null;
    const needsL3 =
      l3Actions.has(sealed.action_type) ||
      funded ||
      sealed.irreversibility === "irreversible" ||
      sealed.irreversibility === "costly-reversible" ||
      !!crossDomain;

    card.consumed = true;
    this.consumedApproveIds.add(msg.id);
    this.pendingCount = Math.max(0, this.pendingCount - 1);
    if (needsL3) {
      const crossNote = crossDomain ? ", cross-domain" : "";
      return {
        ok: false,
        code: "MANDATORY_ESCALATE_L3_REQUIRED",
        reason:
          "Approval recorded, but " +
          sealed.action_type +
          " (" +
          sealed.irreversibility +
          crossNote +
          ") requires L3 under §9.2; this Core-L2 sample MUST NOT execute it and raises mandatory escalate.",
      };
    }
    return {
      ok: true,
      effect: "card_ack",
      detail:
        "Interactive approval card consumed as demo acknowledgement for " +
        sealed.action_type +
        " on " +
        sealed.target.join(",") +
        ". Core-L2 sample: NOT a protocol authorization_grant (§17.4); production must verify §14.1 tokens before side effects.",
    };
  }
}
