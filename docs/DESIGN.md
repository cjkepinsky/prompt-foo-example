# Design and maintainability

| Pattern / practice | Application |
| --- | --- |
| Adapter | A single provider translates the test interface to a concrete HTTP API. |
| Strategy | Deterministic assertions and semantic rubrics evaluate different aspects; Promptfoo orchestrates them. |
| Composition root | One YAML config composes prompts, providers and suites; no custom test engine. |
| Separation of concerns | Policy, scenarios, prompts, transport and evaluation are separate modules. |
| Data-driven testing | Test cases describe inputs and expected behavior without copying transport logic. |
| Dependency injection via configuration | Endpoint, model, token and execution parameters are environmental settings. |
| Fail fast | Invalid settings, HTTP errors and missing output fail rather than returning a fabricated success. |
| Test isolation | Each invocation constructs its own message history; no shared mutable conversation state. |

Add a case to an existing suite; add a suite by referencing it in the composition root. Keep IDs stable, expectations reviewable and business rules in the policy fixture. Change the adapter when the HTTP contract changes. Do not build generic abstractions until multiple concrete use cases require them.

Use a separate, calibrated judge for credible results. Pin dependencies and record the exact model digest, prompt version, dataset revision and parameters for meaningful comparisons. Never commit credentials or real customer conversations. Reports can include prompts and responses; treat them as sensitive. Disable sharing and remote generation, and verify network egress controls when required.

Store conversation history as a JSON string in test variables so Promptfoo does not expand arrays into independent cases.
