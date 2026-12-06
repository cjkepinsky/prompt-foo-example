# Design and maintainability

| Pattern / practice | Application |
| --- | --- |
| Adapter | The baseline and RAG providers implement Promptfoo's public `ApiProvider` interface and adapt calls to the shared Ollama-compatible HTTP helper. |
| Strategy | The keyword retriever sits behind a small `retrieve(query, options)` contract; deterministic checks and semantic rubrics evaluate different aspects. |
| Composition root | Separate baseline and RAG YAML configs compose their prompts, providers and suites; Promptfoo remains the test engine. |
| Separation of concerns | Baseline policy, RAG knowledge, retrieval, scenarios, prompts, transport and evaluation are separate modules. |
| Data-driven testing | Test cases describe inputs and expected behavior without copying transport logic. |
| Dependency injection via configuration | Endpoint, model, token and execution parameters are environmental settings. |
| Fail fast | Invalid settings, HTTP errors and missing output fail rather than returning a fabricated success. |
| Test isolation | Each invocation constructs its own message history; no shared mutable conversation state. |

## TypeScript and runtime lifecycle

Maintained program code, including providers, assertions, retrieval, test generation, scripts and unit tests, uses strict TypeScript with ESM imports. Shared contracts live in `types/index.ts`; provider API responses and call context use Promptfoo's public types pinned by the lockfile. Runtime validation still checks JSON fixtures and HTTP responses because compile-time types do not validate external data.

`npm run typecheck` runs `tsc --noEmit`. `npm run build` first removes stale `dist/` output, then compiles the entire source tree as NodeNext ESM into that directory. Local TypeScript modules use native Node.js package imports (for example `#providers/ollama.ts`), configured in `package.json`. TypeScript resolves the output targets back to source using `rootDir` and `outDir`; emitted aliases retain their `.ts` specifier, which Node.js maps to the compiled `.js` target at runtime. Relative `.ts` imports remain supported through `rewriteRelativeImportExtensions`. No alias rewriting tool or additional dependency is required. Promptfoo configuration and npm commands still point to the compiled `.js` modules. YAML, JSON, Markdown and prompt files remain repository data and are loaded from their source directories at runtime. Generated JavaScript and maps are ignored by Git.

Custom assertions expose a default function export and are referenced without a `:functionName` suffix. This convention avoids the named-suffix/default-export ambiguity observed with Promptfoo 0.126.0 and is retained in 0.127.0. The assertion modules retain named exports for normal TypeScript imports and unit tests.

Add a case to an existing suite; add a suite by referencing it in the composition root. Keep IDs stable, expectations reviewable and business rules in the policy fixture. Change the adapter when the HTTP contract changes. Do not build generic abstractions until multiple concrete use cases require them.

Use a separate, calibrated judge for credible results. The project pins Promptfoo 0.127.0 and uses scoped npm overrides for patched transitive dependencies. Pin dependencies and record the exact model digest, prompt version, dataset revision and parameters for meaningful comparisons. Never commit credentials or real customer conversations. Reports can include prompts and responses; treat them as sensitive. Disable sharing and remote generation, and verify network egress controls when required.

Store conversation history as a JSON string in test variables so Promptfoo does not expand arrays into independent cases.
