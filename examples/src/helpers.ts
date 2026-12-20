import { randomBytes } from "node:crypto";
import type { AimpEnvelope, SpeechAct, SourceLevel } from "./types.ts";
import { intentHash } from "./hash.ts";

export function newId(prefix = "msg"): string {
  return `${prefix}_${randomBytes(16).toString("hex")}`;
}

export function stubSign(msg: AimpEnvelope): string {
  return "SIG:" + intentHash(msg).slice(0, 32);
}

export function baseMessage(
  partial: Partial<AimpEnvelope> & Pick<AimpEnvelope, "from" | "to" | "act" | "body" | "thread_id">,
): AimpEnvelope {
  const msg: AimpEnvelope = {
    aimp: "1.0",
    id: partial.id ?? newId(),
    thread_id: partial.thread_id,
    room_id: partial.room_id,
    task_ref: partial.task_ref,
    target_event: partial.target_event ?? null,
    from: partial.from,
    to: partial.to,
    mentions: partial.mentions,
    audience: partial.audience,
    exp: partial.exp,
    key_id: partial.key_id,
    reply_to: partial.reply_to,
    ts: partial.ts ?? new Date().toISOString().replace(/\.\d{3}Z$/, "Z"),
    act: partial.act,
    source_level: (partial.source_level ?? "peer") as SourceLevel,
    classification: partial.classification ?? "internal",
    body: partial.body,
    locale: partial.locale ?? "en-US",
    payload: partial.payload,
    capability_token: partial.capability_token,
    intent_origin: partial.intent_origin,
    artifacts: partial.artifacts,
  };
  if (partial.sig === "AUTO") {
    msg.audience = msg.audience ?? [msg.to[0], msg.thread_id];
    msg.exp = msg.exp ?? new Date(Date.now() + 5 * 60_000).toISOString().replace(/\.\d{3}Z$/, "Z");
    msg.key_id = msg.key_id ?? "k_demo";
    msg.sig = stubSign(msg);
  } else if (partial.sig) {
    msg.sig = partial.sig;
  }
  return msg;
}

export type { SpeechAct };
