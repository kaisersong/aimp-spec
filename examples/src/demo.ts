/**
 * Runnable demo: discussion vs commitment, and approval-card gate.
 */
import { TaskStore } from "./state.ts";
import { ApprovalGate } from "./approval.ts";
import { baseMessage } from "./helpers.ts";
import { proposalFromModel } from "./adapter.ts";
import type { ApprovalObject } from "./types.ts";
import { approvalObjectHash } from "./hash.ts";

console.log("=== AIMP sample demo ===\n");

const store = new TaskStore();
const thread = "thr_demo";
const task = "task_demo";

const brainstorm = proposalFromModel({
  text: "Let's brainstorm the outline before we commit.",
  from: "agent://example/grok-adapter",
  to: ["human://example/owner"],
  thread_id: thread,
});
console.log("1) Discussion proposal:", brainstorm.act, "→", store.apply(brainstorm).reason);

const propose = baseMessage({
  from: "agent://example/writer",
  to: ["human://example/owner"],
  thread_id: thread,
  task_ref: task,
  act: "propose",
  body: "I can deliver the outline by Thursday.",
  payload: {
    kind: "task.propose@1",
    must_understand: true,
    description: "sample task",
    expires: "2099-01-01T12:00:00Z",
    reviewer: "human://example/kai",
    deadline: "2026-12-18T09:00:00Z",
    budget: "none",
    acceptance: { predicates: ["outline has three sections"] },
    assignee: "agent://example/writer",
  },
  sig: "AUTO",
});
console.log("2) Propose:", store.apply(propose));

const textual = baseMessage({
  from: "human://example/owner",
  to: ["agent://example/writer"],
  thread_id: thread,
  act: "chat",
  body: "approved",
});
console.log("3) Chat 'approved' on task store:", store.apply(textual).reason);

const accept = baseMessage({
  from: "human://example/owner",
  to: ["agent://example/writer"],
  thread_id: thread,
  task_ref: task,
  act: "accept",
  source_level: "principal",
  body: "Accepted via trusted client control.",
  payload: { kind: "task.accept@1", must_understand: true, terms_hash: "demo", caveats: [] },
  sig: "AUTO",
      target_event: { id: "msg_target_fixture", hash: "target-intent-hash-fixture" },
    });
console.log("4) Principal accept:", store.apply(accept));

const gate = new ApprovalGate();
const object: ApprovalObject = {
  schema_version: "aimp.approval-object@1",
  task_ref: task,
  action_type: "send",
  target: ["mailto:partner@example.com"],
  amount: "none",
  irreversibility: "costly-reversible",
  artifacts: [{ ref: "artifact://out/outline.md", version: 1, sha256: "c".repeat(64) }],
  payload: { subject: "Outline for review" },
  constraints: {},
};
const card = gate.registerRequest(
  object,
  new Date(Date.now() + 3600_000).toISOString().replace(/\.\d{3}Z$/, "Z"),
  "apr_demo",
  { thread_id: thread, request_intent_hash: "demo-request-intent-hash-placeholder" },
);
console.log("5) Approval card hash:", card.object_hash.slice(0, 16) + "…");

const chatAuth = gate.tryAuthorize({
  chatText: "approved",
  executionObjectHash: card.object_hash,
  request_id: "apr_demo",
});
console.log("6) Authorize via chat 'approved':", chatAuth);

const real = gate.tryAuthorize({
  approveMessage: baseMessage({
    from: "human://example/owner",
    to: ["system://gateway"],
    thread_id: thread,
    task_ref: task,
    act: "approve",
    source_level: "principal",
    body: "Approved sending outline.md to partner@example.com.",
    payload: {
      kind: "aimp.approve@1",
      must_understand: true,
      mode: "interactive",
      object_hash: card.object_hash,
      schema_version: "aimp.approval-object@1",
    },
    target_event: { id: "apr_demo", hash: "demo-request-intent-hash-placeholder" },
    exp: "2099-01-01T00:00:00Z",
    audience: ["system://gateway"],
    key_id: "k_owner",
    sig: "AUTO",
  }),
  executionObjectHash: approvalObjectHash(object),
  request_id: "apr_demo",
});
console.log("7) Authorize via approval card:", real);


// Internal write: not a §9.2 action; a matching approval card yields a demo card_ack only, not protocol authorization.
const gate2 = new ApprovalGate();
const writeObject: ApprovalObject = {
  ...object,
  action_type: "write",
  target: ["artifact://internal/outline.md"],
  irreversibility: "reversible",
  amount: "none",
};
const card2 = gate2.registerRequest(
  writeObject,
  new Date(Date.now() + 3600_000).toISOString().replace(/\.\d{3}Z$/, "Z"),
  "apr_demo_write",
  { thread_id: thread, request_intent_hash: "demo-write-intent-hash-placeholder" },
);
const writeApprove = baseMessage({
  from: "human://example/owner",
  to: ["system://gateway"],
  thread_id: thread,
  task_ref: task,
  act: "approve",
  source_level: "principal",
  body: "Approved updating the internal outline.",
  payload: {
    kind: "aimp.approve@1",
    must_understand: true,
    mode: "interactive",
    object_hash: card2.object_hash,
    schema_version: "aimp.approval-object@1",
  },
  target_event: { id: "apr_demo_write", hash: "demo-write-intent-hash-placeholder" },
  exp: "2099-01-01T00:00:00Z",
  audience: ["system://gateway"],
  key_id: "k_owner",
  sig: "AUTO",
});
console.log(
  "8) Card ack for internal write (demo only, not protocol auth):",
  gate2.tryAuthorize({
    approveMessage: writeApprove,
    executionObjectHash: approvalObjectHash(writeObject),
    request_id: "apr_demo_write",
  }),
);
console.log("\nDone.");
