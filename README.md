# AIMP (Agent Intent Messaging Protocol) Specification — v3.3

**AIMP** is a collaboration protocol for the agent era: it uses instant-messaging (IM) sessions as the top layer and embeds a progressively structured intent core inside each message envelope, so humans and agents (and agents with agents) can negotiate, delegate, deliver, and accept work in one shared conversation space.

- **Status**: Design specification proposal (`v3.3`), Apache-2.0 licensed.
- **Origin**: Extracted from [`kaisersong/KTeam`](https://github.com/kaisersong/KTeam) (`spec/aimp/v3.3/`).
- **Important Notice (Reference Examples)**: The TypeScript implementation under `examples/` is an illustrative Core-L2 reference/experimental implementation. Its signature helpers use **stub signatures** (`SIG:` + intent-hash prefix), **NOT** production Ed25519 / RFC 8785 (JCS) cryptographic verification. Do not use `examples/` signatures as production authentication.

## Repository Contents

| Path | Description |
|---|---|
| `llms.txt` | Machine-readable index and agent consumption rules for AIMP v3.3 |
| `aimp-design-spec-v3.3.md` | Full normative AIMP v3.3 design specification (Chinese, based on v3.2 + implementer clarifications) |
| `aimp-design-spec-v3.3.html` | Self-contained HTML rendering with embedded diagrams |
| `schemas/` | JSON Schemas, test vectors, handshake schemas, contract templates, and `aimp-approval-envelope.schema.json` (draft 2020-12) |
| `diagrams/` | Architecture, discussion-vs-task, commitment-flow, approval-card sequence, and adapter diagrams (`.mmd` + `.png`) |
| `examples/` | Core-L2 TypeScript reference examples and unit tests (`stub` signatures; experimental) |
| `review/` | Redacted adversarial review and disposition summary |

## License

Licensed under the [Apache License 2.0](LICENSE).
