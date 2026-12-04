# Design and maintainability

| Pattern / practice | Application |
| --- | --- |
| Adapter | The baseline and RAG providers adapt Promptfoo calls to the shared Ollama-compatible HTTP helper. |
| Strategy | The keyword retriever sits behind a small `retrieve(query, options)` contract; deterministic checks and semantic rubrics evaluate different aspects. |
| Composition root | Separate baseline and RAG YAML configs compose their prompts, providers and suites; Promptfoo remains the test engine. |
| Separation of concerns | Baseline policy, RAG knowledge, retrieval, scenarios, prompts, transport and evaluation are separate modules. |
| Data-driven testing | Test cases describe inputs and expected behavior without copying transport logic. |
| Dependency injection via configuration | Endpoint, model, token and execution parameters are environmental settings. |
| Fail fast | Invalid settings, HTTP errors and missing output fail rather than returning a fabricated success. |
| Test isolation | Each invocation constructs its own message history; no shared mutable conversation state. |

Add a case to an existing suite; add a suite by referencing it in the composition root. Keep IDs stable, expectations reviewable and business rules in the policy fixture. Change the adapter when the HTTP contract changes. Do not build generic abstractions until multiple concrete use cases require them.

Use a separate, calibrated judge for credible results. Pin dependencies and record the exact model digest, prompt version, dataset revision and parameters for meaningful comparisons. Never commit credentials or real customer conversations. Reports can include prompts and responses; treat them as sensitive. Disable sharing and remote generation, and verify network egress controls when required.

Store conversation history as a JSON string in test variables so Promptfoo does not expand arrays into independent cases.
