# AIMP examples

Sample TypeScript implementation of a **Core-L2 oriented subset** of the Agent Intent Messaging Protocol (AIMP):

- Envelope validation (L0 discussion vs L2+ effect-bearing messages)
- Discussion vs task/commitment state projection
- Approval-card gate that rejects textual `"approved"` / `"ok"` / emoji / agent claims
- Adapters that turn Claude/Grok-style model output, MCP tool plans, and A2A task updates into *proposed* AIMP messages (gateway decides effect)

This is **illustrative**, not a conformance suite. Signatures use a demo stub (`SIG:` + intent-hash prefix). Production MUST use Ed25519 over RFC 8785 JCS projections as described in the design spec.

## Requirements

- Node.js 22+ (uses `--experimental-strip-types`)

## Run

```bash
cd examples
npm test
npm run demo
```

## Layout

| File | Role |
|------|------|
| `src/types.ts` | Envelope, acts, states, approval object |
| `src/hash.ts` | SHA-256 helpers + approval/intent hashing |
| `src/validate.ts` | Envelope validation & kind/level inference |
| `src/state.ts` | Commitment state projector |
| `src/approval.ts` | Approval-card gate |
| `src/adapter.ts` | Model / MCP / A2A adapters |
| `src/helpers.ts` | Test helpers / stub signing |
| `src/aimp.test.ts` | Tests |
| `src/demo.ts` | Console walkthrough |
