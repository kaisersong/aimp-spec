/**
 * AIMP sample types — illustrative Core-L2 subset.
 * Aligned with AIMP design principles (envelope, acts, commitment states, approval cards).
 * Not a full conformance implementation.
 */

export type SourceLevel = "principal" | "peer" | "environment";
export type StructureLevel = "L0" | "L1" | "L2" | "L3";
export type Irreversibility = "reversible" | "costly-reversible" | "irreversible";

export type SpeechAct =
  | "chat"
  | "inform"
  | "request"
  | "clarify"
  | "propose"
  | "counter"
  | "accept"
  | "reject"
  | "delegate"
  | "cancel"
  | "progress"
  | "deliver"
  | "review"
  | "approve"
  | "escalate"
  | "resume"
  | "stop"
  | "dispute"
  | "ruling";

/** Discussion messages create no obligations. Task/commitment events drive the state machine. */
export type MessageKind = "discussion" | "task" | "authorization" | "system";

export interface TargetEvent {
  id: string;
  hash: string;
}

export interface Acceptance {
  predicates: string[];
  subjective?: string;
  trust_root?: string;
}

export interface Budget {
  amount: string;
  currency: string;
}

export interface ArtifactRef {
  ref: string;
  version: number;
  sha256: string;
  media_type?: string;
}

export interface CapabilityTokenRef {
  ref?: string;
  chain_head?: string;
  inline?: Record<string, unknown>;
}

export interface ApprovalObject {
  schema_version: string;
  task_ref: string;
  action_type: "read" | "write" | "execute" | "send" | "pay";
  target: string[];
  amount: "none" | Budget;
  irreversibility: Irreversibility;
  artifacts: ArtifactRef[];
  payload: Record<string, unknown>;
  constraints: Record<string, unknown>;
}

export interface AimpEnvelope {
  aimp: "1.0";
  id: string;
  thread_id: string;
  room_id?: string;
  task_ref?: string;
  control_ref?: string;
  target_event?: TargetEvent | null;
  from: string;
  to: string[];
  mentions?: string[];
  audience?: string[];
  exp?: string;
  key_id?: string;
  reply_to?: string;
  ts: string;
  act: SpeechAct;
  source_level: SourceLevel;
  classification?: "public" | "internal" | "confidential";
  body: string;
  locale?: string;
  payload?: Record<string, unknown> & { kind?: string; must_understand?: boolean };
  capability_token?: CapabilityTokenRef;
  intent_origin?: Array<{ id: string; content_hash: string }>;
  artifacts?: ArtifactRef[];
  /** Present only after sequencing; sender MUST NOT fill this. */
  sequencing?: Record<string, unknown>;
  /** Signature hex; required for L2+ effect. Sample uses a stub verifier. */
  sig?: string;
}

export type CommitmentState =
  | "proposed"
  | "pending_activation"
  | "committed"
  | "working"
  | "blocked"
  | "delivered"
  | "result_unknown"
  | "disputed"
  | "accepted"
  | "settled"
  | "declined"
  | "expired"
  | "halted"
  | "cancelled";

export interface TaskProjection {
  task_ref: string;
  state: CommitmentState;
  terms_hash?: string;
  assignee?: string;
  previous_state?: CommitmentState;
  events: string[];
}

export interface ApprovalCard {
  request_id: string;
  /** Deep-cloned snapshot taken at registration; callers get copies only. */
  approval_object: ApprovalObject;
  object_hash: string;
  exp: string;
  mode: "interactive" | "standing";
  consumed: boolean;
  /** Thread that registered the card; approve must match. */
  thread_id: string;
  /** Intent hash of the approval request (target_event.hash on approve). */
  request_intent_hash: string;
}

export type EffectDecision =
  | { ok: true; effect: "none" | "state_transition" | "card_ack"; detail: string }
  | { ok: false; reason: string; code: string };
