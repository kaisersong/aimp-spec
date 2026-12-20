import type { AimpEnvelope, MessageKind, StructureLevel } from "./types.ts";
import { intentHash, approvalObjectHash } from "./hash.ts";
import type { ApprovalObject } from "./types.ts";

const LABEL_ACTS = new Set(["chat", "inform", "progress", "subscribe", "unsubscribe"]);
const AUTH_ACTS = new Set(["approve", "approval-request"]);
const TASK_ACTS = new Set([
  "request", "clarify", "propose", "counter", "accept", "reject", "delegate",
  "cancel", "deliver", "review", "escalate", "resume", "stop", "dispute", "ruling",
]);

export interface ValidationResult {
  ok: boolean;
  errors: string[];
  kind: MessageKind;
  structure_level: StructureLevel;
  intent_hash?: string;
}

/** Registered system events (§8.2). Any other sys.* suffix is not accepted. */
const REGISTERED_SYS_ACTS = new Set([
  "sys.epoch", "sys.lease_renewed", "sys.lease_expired", "sys.timeout", "sys.activation_timeout",
  "sys.activated", "sys.effect_unknown", "sys.reconciled", "sys.reconcile_timeout",
  "sys.block_timeout", "sys.review_timeout", "sys.ruling_timeout", "sys.revoked", "sys.owner_changed",
  "sys.settled", "sys.action_epoch", "sys.session_active", "sys.session_timeout", "sys.deadline", "sys.not_selected",
]);

/** Registered effect-bearing acts this sample recognizes but does not implement (§8.2). */
const UNSUPPORTED_EFFECT_ACTS = new Set([
  "task.amend", "effect.register", "effect.update", "governance.grant", "governance.revoke",
  "session.propose", "session.counter", "session.accept", "session.reject", "session.confirm",
]);

function inferKind(act: string): MessageKind {
  if (AUTH_ACTS.has(act)) return "authorization";
  if (act.startsWith("sys.")) return "system";
  if (TASK_ACTS.has(act)) return "task";
  // Only registered discussion labels take the weak path. Unknown or unimplemented
  // effect-bearing acts (task.amend, effect.*, ...) are never treated as discussion.
  if (LABEL_ACTS.has(act)) return "discussion";
  return "task";
}

function inferLevel(msg: AimpEnvelope): StructureLevel {
  if (msg.capability_token && msg.intent_origin && msg.sig) return "L3";
  if (msg.payload && msg.sig) return "L2";
  if (msg.act && msg.act !== "chat" && !msg.payload) return "L1";
  return "L0";
}

/**
 * Envelope validation (sample).
 * L0/L1 discussion messages are accepted with weak requirements.
 * L2+ task/authorization messages require audience, exp, key_id, sig, and payload for effect.
 */

function presentNonNull(payload: Record<string, unknown>, field: string): boolean {
  return field in payload && payload[field] !== undefined && payload[field] !== null;
}

function nonEmptyString(value: unknown): boolean {
  return typeof value === "string" && value.length > 0;
}

const stringishFields = new Set([
  "description", "deadline", "expires", "assignee", "reviewer",
  "old_terms_hash", "terms_hash", "reason", "decision", "trust_root", "resolver", "restore_state",
  "reason_code", "question", "pause_until", "mode", "object_hash", "schema_version",
  "parent_task", "lease_until", "purpose", "currency",
  "accept_hash", "contract_hash", "receipt_proof",
  "action_type", "irreversibility", "normalized_hash",
]);

function isMoneyAmount(value: unknown): boolean {
  if (value === "none") return true;
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const o = value as Record<string, unknown>;
  // Closed money object: only amount + currency (§7.4 / aimp-v3.1-schemas).
  for (const k of Object.keys(o)) {
    if (k !== "amount" && k !== "currency") return false;
  }
  if (!nonEmptyString(o.amount) || !nonEmptyString(o.currency)) return false;
  // No leading zeros; optional fractional part.
  if (!/^(0|[1-9]\d*)(\.\d+)?$/.test(String(o.amount))) return false;
  if (!/^[A-Z]{3}$/.test(String(o.currency))) return false;
  return true;
}

function validateApprovalObjectStructure(
  obj: Record<string, unknown>,
  errors: string[],
  label = "approval_object",
): void {
  const allowedObjKeys = new Set([
    "schema_version", "task_ref", "action_type", "target", "amount", "irreversibility", "artifacts", "payload", "constraints",
  ]);
  for (const k of Object.keys(obj)) {
    if (!allowedObjKeys.has(k)) errors.push(label + "." + k + " is not allowed (additionalProperties false) (§13.1)");
  }
  for (const f of ["schema_version", "task_ref", "action_type", "target", "amount", "irreversibility", "artifacts", "payload", "constraints"]) {
    if (!(f in obj) || obj[f] === undefined || obj[f] === null) errors.push(label + "." + f + " required (§13.1)");
  }
  if (Object.keys(obj).length === 0) errors.push(label + " must not be empty (§13.1)");
  if (!nonEmptyString(obj.task_ref)) errors.push(label + ".task_ref must be a non-empty string (§13.1)");
  if (!nonEmptyString(obj.schema_version)) errors.push(label + ".schema_version must be a non-empty string (§13.1)");
  if (!Array.isArray(obj.target) || obj.target.length === 0 || !obj.target.every((x) => typeof x === "string" && x.length > 0)) {
    errors.push(label + ".target must be a non-empty string array (§13.1)");
  }
  if (!isMoneyAmount(obj.amount)) errors.push(label + '.amount must be "none" or closed {amount,currency} (§7.5, §13.1)');
  if (!Array.isArray(obj.artifacts)) errors.push(label + ".artifacts must be an array (§13.1)");
  if (typeof obj.payload !== "object" || obj.payload === null || Array.isArray(obj.payload)) errors.push(label + ".payload must be an object (§13.1)");
  if (typeof obj.constraints !== "object" || obj.constraints === null || Array.isArray(obj.constraints)) errors.push(label + ".constraints must be an object (§13.1)");
  const actionOk = ["read", "write", "execute", "send", "pay"];
  if (typeof obj.action_type !== "string" || !actionOk.includes(obj.action_type)) errors.push(label + ".action_type must be read|write|execute|send|pay (§13.1)");
  const irrOk = ["reversible", "costly-reversible", "irreversible"];
  if (typeof obj.irreversibility !== "string" || !irrOk.includes(obj.irreversibility)) errors.push(label + ".irreversibility invalid (§13.1)");
}

function validateArtifacts(artifacts: unknown, errors: string[], label = "artifacts"): void {
  if (!Array.isArray(artifacts) || artifacts.length === 0) {
    errors.push(label + " must be a non-empty array (§7.2)");
    return;
  }
  artifacts.forEach((a, idx) => {
    if (!a || typeof a !== "object" || Array.isArray(a)) {
      errors.push(label + "[" + idx + "] must be an object (§7.2)");
      return;
    }
    const o = a as Record<string, unknown>;
    if (!nonEmptyString(o.ref)) errors.push(label + "[" + idx + "].ref must be a non-empty string (§7.2)");
    if (typeof o.version !== "number" || !Number.isInteger(o.version) || o.version < 1) {
      errors.push(label + "[" + idx + "].version must be an integer >= 1 (§7.2)");
    }
    if (typeof o.sha256 !== "string" || !/^[0-9a-f]{64}$/.test(o.sha256)) {
      errors.push(label + "[" + idx + "].sha256 must be 64 lowercase hex chars (§7.2)");
    }
  });
}



function isPlainObject(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

/** acceptance: object with predicates (string array) and/or subjective (string); trust_root optional string (§7.5). */
function validateAcceptance(value: unknown, errors: string[], act: string): void {
  if (!isPlainObject(value)) {
    errors.push("payload.acceptance must be an object {predicates, subjective?, trust_root?} for " + act + " (§7.5)");
    return;
  }
  const allowed = new Set(["predicates", "subjective", "trust_root"]);
  for (const k of Object.keys(value)) {
    if (!allowed.has(k)) errors.push("payload.acceptance." + k + " is not a registered acceptance field (§7.5)");
  }
  if ("predicates" in value && value.predicates !== undefined) {
    if (!Array.isArray(value.predicates) || !value.predicates.every((p) => typeof p === "string")) {
      errors.push("payload.acceptance.predicates must be an array of strings (§7.5)");
    }
  }
  if ("subjective" in value && value.subjective !== undefined && typeof value.subjective !== "string") {
    errors.push("payload.acceptance.subjective must be a string (§7.5)");
  }
  if ("trust_root" in value && value.trust_root !== undefined && !nonEmptyString(value.trust_root)) {
    errors.push("payload.acceptance.trust_root must be a non-empty string (§7.5)");
  }
  const hasPredicates = Array.isArray(value.predicates) && value.predicates.length > 0;
  const hasSubjective = typeof value.subjective === "string" && value.subjective.length > 0;
  if (!hasPredicates && !hasSubjective) {
    errors.push("payload.acceptance must contain non-empty predicates or a subjective criterion (§7.5)");
  }
}

/** lineage: array of ancestor records {task_ref, assignee, hop}; root first (§7.2, §10.2). */
function validateLineage(value: unknown, errors: string[], taskRef: unknown, parentTask?: unknown): void {
  if (!Array.isArray(value)) {
    errors.push("payload.lineage must be an array of {task_ref, assignee, hop} (§7.2, §10.2)");
    return;
  }
  if (value.length === 0) {
    errors.push("payload.lineage must contain at least the parent task record (§10.2: child lineage = verified parent lineage + parent record)");
  }
  const seen = new Set<string>();
  value.forEach((item, idx) => {
    if (!isPlainObject(item)) {
      errors.push("payload.lineage[" + idx + "] must be an object {task_ref, assignee, hop} (§7.2, §10.2)");
      return;
    }
    for (const k of Object.keys(item)) {
      if (k !== "task_ref" && k !== "assignee" && k !== "hop") {
        errors.push("payload.lineage[" + idx + "]." + k + " is not a registered lineage field (§7.2)");
      }
    }
    if (!nonEmptyString(item.task_ref)) errors.push("payload.lineage[" + idx + "].task_ref must be a non-empty string (§7.2)");
    if (!nonEmptyString(item.assignee)) errors.push("payload.lineage[" + idx + "].assignee must be a non-empty string (§7.2)");
    if (typeof item.hop !== "number" || !Number.isInteger(item.hop) || item.hop < 0) {
      errors.push("payload.lineage[" + idx + "].hop must be an integer >= 0 (§7.2)");
    }
    if (typeof taskRef === "string" && item.task_ref === taskRef) {
      errors.push("payload.lineage must not contain the current task_ref (§10.2)");
    }
    if (typeof item.task_ref === "string") {
      if (seen.has(item.task_ref)) errors.push("payload.lineage must not repeat an ancestor (cycle) (§10.2)");
      seen.add(item.task_ref);
    }
    if (typeof item.hop === "number" && Number.isInteger(item.hop) && item.hop !== idx) {
      errors.push("payload.lineage[" + idx + "].hop must equal its position " + idx + " (root first, §7.2, §10.2)");
    }
  });
}

export function validateEnvelope(msg: AimpEnvelope, opts?: { now?: () => Date; checkExp?: boolean }): ValidationResult {
  const errors: string[] = [];
  if (msg.aimp !== "1.0") errors.push("aimp version must be 1.0");
  if (!msg.id) errors.push("id required");
  if (!msg.thread_id) errors.push("thread_id required");
  if (typeof msg.from !== "string" || !msg.from) {
    errors.push("from must be a non-empty string (§7.2)");
  }
  if (!Array.isArray(msg.to) || msg.to.length === 0) errors.push("to required");
  if (!msg.ts) errors.push("ts required");
  if (!msg.act) errors.push("act required");
  if (!msg.source_level) errors.push("source_level required");
  if (typeof msg.body !== "string") errors.push("body required");

  const kind = inferKind(msg.act);
  let structure_level = inferLevel(msg);

  if (typeof msg.act === "string" && msg.act.startsWith("sys.") && !REGISTERED_SYS_ACTS.has(msg.act)) {
    errors.push("act " + msg.act + " is not a registered system event (§8.2: arbitrary sys suffixes are not accepted)");
  }
  if (typeof msg.act === "string" && !LABEL_ACTS.has(msg.act) && !TASK_ACTS.has(msg.act) && !AUTH_ACTS.has(msg.act) && !(msg.act.startsWith("sys.") && REGISTERED_SYS_ACTS.has(msg.act))) {
    errors.push(
      "act " + msg.act + (UNSUPPORTED_EFFECT_ACTS.has(msg.act) ? " is registered but not implemented by this sample" : " is not a registered act") +
      "; it is rejected rather than treated as discussion (§8.2)",
    );
  }

  // Claiming a load-bearing payload without L2 material is invalid (not silently L1).
  const claimsEffectPayload =
    !!msg.payload &&
    msg.payload.must_understand === true &&
    typeof msg.payload.kind === "string" &&
    /^(task\.|aimp\.(approve|approval-request|clarify))/i.test(msg.payload.kind);
  if (claimsEffectPayload && structure_level !== "L2" && structure_level !== "L3") {
    structure_level = "L2";
  }

  // Effect-bearing kinds (task, authorization, system) are never accepted on the weak L0/L1 path,
  // regardless of payload shape or must_understand. They must carry L2 material and a valid sample signature.
  const effectBearing = kind === "task" || kind === "authorization" || kind === "system";
  if (!effectBearing && (kind === "discussion" || structure_level === "L0" || structure_level === "L1")) {
    return {
      ok: errors.length === 0,
      errors,
      kind,
      structure_level,
    };
  }
  if (effectBearing && structure_level !== "L2" && structure_level !== "L3") {
    structure_level = "L2";
  }

  // Task and authorization messages must carry a registered, must-understand payload.
  if (kind === "task" || kind === "authorization") {
    if (!msg.payload || typeof msg.payload !== "object") {
      errors.push("payload required for task/authorization messages");
    } else {
      if (typeof msg.payload.kind !== "string" || !msg.payload.kind) errors.push("payload.kind required for task/authorization messages");
      if (msg.payload.must_understand !== true) errors.push("payload.must_understand must be true for task/authorization messages");
    }
  }

  // Registered kind and required business fields for task/authorization payloads (§7.5, §8.2).
  if ((kind === "task" || kind === "authorization") && msg.payload && typeof msg.payload === "object") {
    const expectedKind = msg.act === "clarify" || msg.act === "approve" || msg.act === "approval-request" ? "aimp." + msg.act + "@1" : "task." + msg.act + "@1";
    if (typeof msg.payload.kind === "string" && msg.payload.kind && msg.payload.kind !== expectedKind) {
      errors.push("payload.kind " + msg.payload.kind + " is not the registered kind " + expectedKind + " for act " + msg.act);
    }
    const required: Record<string, string[]> = {
      request: ["description", "deadline", "expires", "budget", "acceptance", "assignee", "reviewer"],
      propose: ["description", "deadline", "expires", "budget", "acceptance", "assignee", "reviewer"],
      delegate: ["parent_task", "lineage", "deadline", "expires", "budget", "inputs", "acceptance", "assignee", "reviewer"],
      counter: ["old_terms_hash", "terms", "terms_hash"],
      accept: ["terms_hash", "caveats"],
      reject: ["reason"],
      cancel: ["reason"],
      "task.amend": ["old_terms_hash", "terms", "terms_hash", "signatures"],
      deliver: ["draft", "caveats"],
      review: ["decision", "findings", "trust_root"],
      dispute: ["reason", "claim"],
      ruling: ["decision", "findings", "resolver", "restore_state"],
      stop: ["reason"],
      escalate: ["reason_code", "evidence", "mandatory"],
      resume: ["resolved_causes", "authorization"],
      clarify: ["question", "pause_until"],
      approve: ["mode", "object_hash", "schema_version"],
      "approval-request": ["action_type", "target", "amount", "irreversibility", "normalized_hash", "exp", "schema_version", "approval_object"],
    };
    for (const f of required[msg.act] ?? []) {
      if (!presentNonNull(msg.payload, f)) {
        errors.push("payload." + f + " required and non-null for " + expectedKind + " (§8.2)");
      } else if (stringishFields.has(f) && !nonEmptyString(msg.payload[f])) {
        errors.push("payload." + f + " must be a non-empty string for " + expectedKind + " (§8.2)");
      } else if (f === "caveats" && !Array.isArray(msg.payload[f])) {
        errors.push("payload.caveats must be an array for " + expectedKind + " (§8.2)");
      } else if ((f === "budget" || f === "amount") && presentNonNull(msg.payload, f) && !isMoneyAmount(msg.payload[f])) {
        errors.push('payload.' + f + ' must be "none" or {amount, currency} (§7.5, §8.2)');
      }
    }
    // activation is not a registered task.accept@1 field (§7.5, §8.2); the activation branch is a sequencer verdict.
    if (msg.act === "accept" && msg.payload && "activation" in msg.payload) {
      errors.push("payload.activation is not a registered field of task.accept@1 (§8.2 closed field set)");
    }
    // Structured business fields: check declared shapes, not merely presence (§7.2, §7.5, §10.2).
    if (["request", "propose", "delegate"].includes(msg.act) && presentNonNull(msg.payload, "acceptance")) {
      validateAcceptance(msg.payload.acceptance, errors, msg.act);
    }
    if (msg.act === "delegate" && presentNonNull(msg.payload, "lineage")) {
      validateLineage(msg.payload.lineage, errors, msg.task_ref, msg.payload.parent_task);
      const lin = msg.payload.lineage;
      if (Array.isArray(lin) && lin.length > 0 && typeof msg.payload.parent_task === "string") {
        const last = lin[lin.length - 1];
        if (isPlainObject(last) && last.task_ref !== msg.payload.parent_task) {
          errors.push("payload.lineage last record must be the parent task (task_ref equals parent_task) (§10.2)");
        }
      }
    }
    if (msg.act === "delegate" && presentNonNull(msg.payload, "inputs")) {
      const inputs = msg.payload.inputs;
      if (!Array.isArray(inputs) || !inputs.every((x) => nonEmptyString(x))) {
        errors.push("payload.inputs must be an array of non-empty artifact references for task.delegate@1 (§7.6)");
      }
    }
    if (msg.act === "counter" && presentNonNull(msg.payload, "terms") && !isPlainObject(msg.payload.terms)) {
      errors.push("payload.terms must be an object for task.counter@1 (§8.2)");
    }
    if (msg.act === "escalate") {
      if (presentNonNull(msg.payload, "mandatory") && typeof msg.payload.mandatory !== "boolean") {
        errors.push("payload.mandatory must be a boolean for task.escalate@1 (§8.2)");
      }
      const ev = msg.payload.evidence;
      if (presentNonNull(msg.payload, "evidence") && !Array.isArray(ev) && !isPlainObject(ev)) {
        errors.push("payload.evidence must be an array or object of trigger evidence for task.escalate@1 (§8.2)");
      }
    }
    if (msg.act === "dispute" && presentNonNull(msg.payload, "claim")) {
      const c = msg.payload.claim;
      if (!(nonEmptyString(c) || isPlainObject(c) || Array.isArray(c))) {
        errors.push("payload.claim must be a non-empty string, object, or array for task.dispute@1 (§8.2)");
      }
    }
    if (msg.act === "resume" && presentNonNull(msg.payload, "resolved_causes") && !Array.isArray(msg.payload.resolved_causes)) {
      errors.push("payload.resolved_causes must be an array for task.resume@1 (§8.2)");
    }
    // clarify: payload.reason is only registered for the §9.3 unsupported_kind receipt.
    if (msg.act === "clarify" && "reason" in msg.payload && msg.payload.reason !== undefined && msg.payload.reason !== "unsupported_kind") {
      errors.push('payload.reason is only registered for clarify as "unsupported_kind" (§8.2, §9.3)');
    }
    if (msg.act === "review" && presentNonNull(msg.payload, "findings") && !Array.isArray(msg.payload.findings)) {
      errors.push("payload.findings must be an array for task.review@1 (§7.5, §8.2)");
    }
    // Closed field set for sample-supported task/authorization payloads (§7.5 / §8.2).
    const closed: Record<string, string[]> = {
      request: ["kind", "must_understand", "description", "deadline", "expires", "budget", "acceptance", "assignee", "reviewer"],
      propose: ["kind", "must_understand", "description", "deadline", "expires", "budget", "acceptance", "assignee", "reviewer"],
      delegate: ["kind", "must_understand", "parent_task", "lineage", "deadline", "expires", "budget", "inputs", "acceptance", "assignee", "reviewer"],
      counter: ["kind", "must_understand", "old_terms_hash", "terms", "terms_hash"],
      accept: ["kind", "must_understand", "terms_hash", "caveats"],
      reject: ["kind", "must_understand", "reason"],
      cancel: ["kind", "must_understand", "reason"],
      deliver: ["kind", "must_understand", "draft", "caveats", "approval_object"],
      review: ["kind", "must_understand", "decision", "findings", "trust_root"],
      dispute: ["kind", "must_understand", "reason", "claim"],
      ruling: ["kind", "must_understand", "decision", "findings", "resolver", "restore_state"],
      stop: ["kind", "must_understand", "reason"],
      escalate: ["kind", "must_understand", "reason_code", "evidence", "mandatory"],
      resume: ["kind", "must_understand", "resolved_causes", "authorization"],
      clarify: ["kind", "must_understand", "question", "pause_until", "default", "reason", "unsupported_kind", "unsupported_version", "body_segments"],
      approve: ["kind", "must_understand", "mode", "object_hash", "schema_version", "token_id"],
      "approval-request": ["kind", "must_understand", "action_type", "target", "amount", "irreversibility", "normalized_hash", "exp", "schema_version", "approval_object"],
    };
    const allowed = closed[msg.act];
    // body_segments is a cross-cutting optional extension for mixed-source annotation (§7.2, §12).
    const commonOptional = new Set(["body_segments"]);
    if (allowed) {
      for (const k of Object.keys(msg.payload)) {
        if (!allowed.includes(k) && !commonOptional.has(k)) {
          errors.push("payload." + k + " is not a registered field of " + expectedKind + " (§8.2 closed field set)");
        }
      }
    }
    if (presentNonNull(msg.payload, "body_segments") && !Array.isArray(msg.payload.body_segments)) {
      errors.push("payload.body_segments must be an array when present (§7.2, §12)");
    }
    // §9.3 unsupported_kind clarify: when reason is unsupported_kind, require the unknown kind/version fields.
    if (msg.act === "clarify" && msg.payload?.reason === "unsupported_kind") {
      if (!nonEmptyString(msg.payload.unsupported_kind)) {
        errors.push("payload.unsupported_kind required when reason=unsupported_kind (§9.3)");
      }
      if (!nonEmptyString(msg.payload.unsupported_version)) {
        errors.push("payload.unsupported_version required when reason=unsupported_kind (§9.3)");
      }
    }
  }

  // Minimum structure required by §7.2 / §8.2 for events this sample projects.
  const te = msg.target_event as { id?: string; hash?: string } | null | undefined;
  const hasTarget = !!te && typeof te === "object" && typeof te.id === "string" && !!te.id && typeof te.hash === "string" && !!te.hash;
  const targetRequired = [
    "counter", "accept", "reject", "cancel", "deliver", "review", "approve", "dispute", "ruling",
    "delegate", "escalate", "resume", "clarify",
    "sys.epoch", "sys.lease_renewed", "sys.activated",
  ];
  if (targetRequired.includes(msg.act) && !hasTarget) {
    errors.push("target_event {id, hash} required for " + msg.act + " (§7.2)");
  }
  if (msg.artifacts !== undefined && msg.artifacts !== null && !(msg.act === "deliver" && msg.payload?.draft === false)) {
    if (!Array.isArray(msg.artifacts)) {
      errors.push("artifacts must be an array when present (§7.2)");
    } else if (msg.artifacts.some((a) => !a || typeof a !== "object" || Array.isArray(a))) {
      errors.push("artifacts entries must be objects (§7.2)");
    }
  }
  if (msg.act === "deliver") {
    const draft = msg.payload?.draft;
    if (draft !== undefined && typeof draft !== "boolean") {
      errors.push("payload.draft must be a boolean for task.deliver@1 (§8.2)");
    }
    if (draft === false) {
      validateArtifacts(msg.artifacts, errors, "artifacts");
    }
    if (draft === true) {
      const ao = msg.payload?.approval_object;
      if (!ao || typeof ao !== "object" || Array.isArray(ao)) {
        errors.push("payload.approval_object required for deliver{draft:true} (§8.2)");
      } else {
        validateApprovalObjectStructure(ao as Record<string, unknown>, errors, "payload.approval_object");
        if (msg.task_ref && typeof (ao as any).task_ref === "string" && (ao as any).task_ref !== msg.task_ref) {
          errors.push("payload.approval_object.task_ref must equal envelope task_ref (§13.4)");
        }
      }
    }
  }
  if (msg.act === "approval-request" && msg.payload && typeof msg.payload === "object") {
    if (presentNonNull(msg.payload, "target") && !Array.isArray(msg.payload.target)) {
      errors.push("payload.target must be an array for aimp.approval-request@1 (§8.2)");
    }
    if (presentNonNull(msg.payload, "approval_object") && (typeof msg.payload.approval_object !== "object" || Array.isArray(msg.payload.approval_object) || msg.payload.approval_object === null)) {
      errors.push("payload.approval_object must be a non-null object for aimp.approval-request@1 (§8.2)");
    }
    const irr = msg.payload.irreversibility;
    if (presentNonNull(msg.payload, "irreversibility") && irr !== "reversible" && irr !== "costly-reversible" && irr !== "irreversible") {
      errors.push("payload.irreversibility must be reversible|costly-reversible|irreversible for aimp.approval-request@1 (§13.1)");
    }
    const expPay = msg.payload.exp;
    if (presentNonNull(msg.payload, "exp")) {
      if (!nonEmptyString(expPay) || Number.isNaN(Date.parse(String(expPay)))) {
        errors.push("payload.exp must be a valid ISO-8601 timestamp for aimp.approval-request@1 (§8.2)");
      }
    }
    if (!msg.task_ref || typeof msg.task_ref !== "string") {
      errors.push("task_ref required for approval-request (§8.2)");
    }
    if (!hasTarget) {
      errors.push("target_event {id, hash} required for approval-request (bind prior draft or context event) (§7.2, §7.6.3)");
    }
    const obj = msg.payload.approval_object as Record<string, unknown> | undefined;
    if (obj && typeof obj === "object" && !Array.isArray(obj)) {
      validateApprovalObjectStructure(obj, errors, "approval_object");
      if (typeof obj.task_ref === "string" && msg.task_ref && obj.task_ref !== msg.task_ref) {
        errors.push("approval_object.task_ref must equal envelope task_ref (§13.1)");
      }
      if (typeof obj.schema_version === "string" && nonEmptyString(msg.payload.schema_version) && obj.schema_version !== msg.payload.schema_version) {
        errors.push("approval_object.schema_version must equal payload.schema_version (§13.1)");
      }
      if (Array.isArray(obj.target)) {
        if (Array.isArray(msg.payload.target)) {
          if (JSON.stringify(msg.payload.target) !== JSON.stringify(obj.target)) {
            errors.push("payload.target must equal approval_object.target (§13.1)");
          }
        } else if (presentNonNull(msg.payload, "target")) {
          errors.push("payload.target must be an array matching approval_object.target (§13.1)");
        }
      }
      if (presentNonNull(msg.payload, "amount") && isMoneyAmount(obj.amount)) {
        const pa = msg.payload.amount;
        const oa = obj.amount;
        const same =
          pa === oa ||
          (typeof pa === "object" && pa !== null && typeof oa === "object" && oa !== null &&
            (pa as any).amount === (oa as any).amount && (pa as any).currency === (oa as any).currency);
        if (!same) errors.push("payload.amount must equal approval_object.amount (§13.1)");
      }
      for (const f of ["action_type", "irreversibility"] as const) {
        if (presentNonNull(msg.payload, f) && presentNonNull(obj, f) && msg.payload[f] !== obj[f]) {
          errors.push("payload." + f + " must equal approval_object." + f + " (§13.1)");
        }
      }
      try {
        const expected = approvalObjectHash(obj as unknown as ApprovalObject);
        if (nonEmptyString(msg.payload.normalized_hash) && msg.payload.normalized_hash !== expected) {
          errors.push("payload.normalized_hash must equal the hash of approval_object A (§7.4, §13.1)");
        }
      } catch {
        errors.push("approval_object could not be hashed (§7.4)");
      }
    }
  }
  if (kind === "system") {
    const sysRequired: Record<string, string[]> = {
      "sys.epoch": ["execution_epoch", "lease_until", "purpose"],
      "sys.lease_renewed": ["execution_epoch", "lease_until", "purpose"],
      "sys.settled": ["effect_ids", "settlement_receipts", "amount", "currency", "parties"],
      "sys.activated": ["accept_hash", "terms_hash", "contract_hash", "receipt_proof"],
    };
    const req = sysRequired[msg.act];
    if (req && req.length) {
      if (!msg.payload || typeof msg.payload !== "object") {
        errors.push("payload required for " + msg.act + " (§8.2)");
      } else {
        if (msg.payload.kind !== msg.act + "@1") errors.push("payload.kind must be the registered kind " + msg.act + "@1 for " + msg.act + " (§8.2)");
        if (msg.payload.must_understand !== true) errors.push("payload.must_understand must be true for " + msg.act + " (§8.2)");
        for (const f of req) {
          if (!presentNonNull(msg.payload, f)) {
            errors.push("payload." + f + " required and non-null for " + msg.act + " (§8.2)");
          } else if (stringishFields.has(f) && !nonEmptyString(msg.payload[f])) {
            errors.push("payload." + f + " must be a non-empty string for " + msg.act + " (§8.2)");
          } else if ((f === "effect_ids" || f === "settlement_receipts" || f === "parties") && !Array.isArray(msg.payload[f])) {
            errors.push("payload." + f + " must be an array for " + msg.act + " (§8.2)");
          } else if (f === "execution_epoch" && typeof msg.payload[f] !== "number") {
            errors.push("payload.execution_epoch must be a number for " + msg.act + " (§8.2)");
          }
        }
        const sysClosed: Record<string, string[]> = {
          "sys.epoch": ["kind", "must_understand", "execution_epoch", "lease_until", "purpose"],
          "sys.lease_renewed": ["kind", "must_understand", "execution_epoch", "lease_until", "purpose"],
          "sys.activated": ["kind", "must_understand", "accept_hash", "terms_hash", "contract_hash", "receipt_proof"],
          "sys.settled": ["kind", "must_understand", "effect_ids", "settlement_receipts", "amount", "currency", "parties"],
        };
        const allowSys = sysClosed[msg.act];
        if (allowSys) {
          for (const k of Object.keys(msg.payload)) {
            if (!allowSys.includes(k) && k !== "body_segments") {
              errors.push("payload." + k + " is not a registered field of " + msg.act + "@1 (§8.2 closed field set)");
            }
          }
        }
      }
    }
  }

  if (kind === "system" && !msg.task_ref && !msg.control_ref) {
    errors.push("task_ref or control_ref required for system events");
  }

  // Sequencer-produced system events: from must be a non-empty system:// string (§8.1 / §8.2).
  const sequencerActs = new Set(["sys.activated", "sys.epoch", "sys.lease_renewed"]);
  if (sequencerActs.has(msg.act)) {
    if (typeof msg.from !== "string" || !msg.from) {
      errors.push(msg.act + " from must be a non-empty string beginning with system:// (§8.1, §8.2)");
    } else if (!msg.from.startsWith("system://")) {
      errors.push(msg.act + " must be produced by the source-thread sequencer (system://…) (§8.1, §8.2)");
    }
  }

  // L2+ effect-bearing path
  if (!msg.audience?.length) errors.push("audience required for L2+");
  if (!msg.exp) errors.push("exp required for L2+");
  else {
    const expMs = Date.parse(msg.exp);
    if (Number.isNaN(expMs)) errors.push("exp must be a valid ISO-8601 timestamp (§7.2)");
    else if (opts?.checkExp !== false) {
      // Admission-time check. Projectors of already-sequenced events MUST pass checkExp:false (§7.5).
      const nowMs = (opts?.now ?? (() => new Date()))().getTime();
      if (expMs <= nowMs) errors.push("exp has elapsed; expired signatures have no effect (§7.2, §7.5)");
    }
  }
  if (!msg.key_id) errors.push("key_id required for L2+");
  if (!msg.sig) errors.push("sig required for L2+");
  if (kind === "task" && !msg.task_ref && msg.act !== "clarify") {
    errors.push("task_ref required for task events");
  }
  if (msg.payload?.must_understand === true && !msg.payload.kind) {
    errors.push("must_understand payload requires kind");
  }

  // Sample signature stub: accept "SIG:" + intent hash prefix
  let ih: string | undefined;
  if (msg.sig) {
    ih = intentHash(msg);
    const expected = "SIG:" + ih.slice(0, 32);
    if (msg.sig !== expected) {
      errors.push("sig verification failed (sample stub)");
    }
  }

  return {
    ok: errors.length === 0,
    errors,
    kind,
    structure_level,
    intent_hash: ih,
  };
}

export function classifyMessage(msg: AimpEnvelope): { kind: MessageKind; level: StructureLevel } {
  return { kind: inferKind(msg.act), level: inferLevel(msg) };
}

export { LABEL_ACTS, AUTH_ACTS, TASK_ACTS };
