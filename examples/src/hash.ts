import { createHash } from "node:crypto";
import type { ApprovalObject, AimpEnvelope } from "./types.ts";

/** SHA-256 hex of UTF-8 bytes. No Unicode normalization (matches AIMP body_hash rule). */
export function sha256Hex(input: string | Buffer): string {
  return createHash("sha256").update(input).digest("hex");
}

/**
 * Minimal deterministic JSON canonicalization for the sample.
 * Production MUST use RFC 8785 JCS. This subset is enough for demos/tests.
 */
export function canonicalize(value: unknown): string {
  if (value === null || typeof value !== "object") {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return "[" + value.map(canonicalize).join(",") + "]";
  }
  const obj = value as Record<string, unknown>;
  const keys = Object.keys(obj).sort();
  return "{" + keys.map((k) => JSON.stringify(k) + ":" + canonicalize(obj[k])).join(",") + "}";
}

export function bodyHash(body: string): string {
  return sha256Hex(Buffer.from(body, "utf8"));
}

export function payloadHash(payload: unknown): string {
  return sha256Hex(canonicalize(payload));
}

/** Approval object hash — what the card shows MUST equal what execution binds to. */
export function approvalObjectHash(obj: ApprovalObject): string {
  const domain = Buffer.from("AIMP/1/approval", "utf8");
  const sep = Buffer.from([0]);
  const body = Buffer.from(canonicalize(obj), "utf8");
  return sha256Hex(Buffer.concat([domain, sep, body]));
}

/** Intent projection fields used for L2+ effect checks in this sample. */
export function intentProjection(msg: AimpEnvelope): Record<string, unknown> {
  const out: Record<string, unknown> = {
    aimp: msg.aimp,
    id: msg.id,
    thread_id: msg.thread_id,
    from: msg.from,
    to: msg.to,
    act: msg.act,
    source_level: msg.source_level,
    body_hash: bodyHash(msg.body),
  };
  if (msg.room_id !== undefined) out.room_id = msg.room_id;
  if (msg.task_ref !== undefined) out.task_ref = msg.task_ref;
  if (msg.control_ref !== undefined) out.control_ref = msg.control_ref;
  if (msg.target_event !== undefined) out.target_event = msg.target_event;
  if (msg.mentions !== undefined) out.mentions = msg.mentions;
  if (msg.audience !== undefined) out.audience = msg.audience;
  if (msg.exp !== undefined) out.exp = msg.exp;
  if (msg.key_id !== undefined) out.key_id = msg.key_id;
  if (msg.reply_to !== undefined) out.reply_to = msg.reply_to;
  if (msg.classification !== undefined) out.classification = msg.classification;
  if (msg.payload !== undefined) out.payload_hash = payloadHash(msg.payload);
  if (msg.capability_token !== undefined) out.capability_token = msg.capability_token;
  if (msg.intent_origin !== undefined) out.intent_origin = msg.intent_origin;
  if (msg.artifacts !== undefined) {
    // Malformed artifacts are projected verbatim so that validation can return a structured
    // failure instead of throwing (the message is rejected by the validator regardless).
    if (!Array.isArray(msg.artifacts)) {
      out.artifacts = msg.artifacts;
    } else {
      out.artifacts = msg.artifacts.map((a) =>
        a && typeof a === "object" && !Array.isArray(a)
          ? {
              ref: a.ref,
              version: a.version,
              sha256: a.sha256,
              ...(a.media_type ? { media_type: a.media_type } : {}),
            }
          : a,
      );
    }
  }
  return out;
}

export function intentHash(msg: AimpEnvelope): string {
  const domain = Buffer.from("AIMP/1/intent", "utf8");
  const sep = Buffer.from([0]);
  const body = Buffer.from(canonicalize(intentProjection(msg)), "utf8");
  return sha256Hex(Buffer.concat([domain, sep, body]));
}
