# Insurance AI Quality Framework v0.3.1

A small portfolio project demonstrating scalable black-box AI quality evaluation using [Promptfoo](https://www.promptfoo.dev/) and an Ollama-compatible REST API. It uses a fictional home insurance policy and a small local model. No real customer or insurance data is used.

## What it demonstrates

- 21 baseline scenarios: exactly three in each of seven categories, plus three separate RAG examples and three REST-sourced cases.
- Deterministic TypeScript assertions combined with semantic LLM-as-a-judge evaluation.
- Strict TypeScript source compiled to isolated ESM JavaScript under `dist/` before execution.
- External test datasets, versioned prompts, independent target and judge, multi-turn HTTP calls.
- Selectable evaluation profiles, concurrency, repetitions, shard ranges, HTML/JSON/JUnit outputs.
- A separate, three-case RAG example with deterministic keyword retrieval and local LLM-as-a-judge context metrics.
- Docker, simple GitHub Actions, a deterministic HTTP mock and unit tests.

Not a replacement for API contract/UI testing, load testing, full security assessments, production monitoring or real policy validation. This is an evaluation harness, not a production chatbot or evaluation service. Security tests are hand-authored probes, not a complete automated red-team campaign.

## Quick start

Requires Node.js 24.15.0 or later within 24.x, or Node.js 26+, npm, and a running Ollama-compatible server for live evaluations. The pinned evaluation engine is Promptfoo 0.127.0.

```sh
npm ci
npm run typecheck
npm run build
npm run test:unit
cp .env.example .env
ollama pull qwen3.5:4b-q4_K_M
npm run healthcheck
npm run test:smoke
npm run test:rag
npm run report
```

On Windows PowerShell, use `Copy-Item .env.example .env`. If the server is remote, install/pull the model on that server. Configure `TARGET_API_URL`, `TARGET_MODEL`, `JUDGE_API_URL` and `JUDGE_MODEL` in `.env`; optional bearer tokens are supported. The URLs must implement Ollama's `/api/chat` request and response contract. For a different REST contract, change the adapter only.

The committed `package-lock.json` pins the complete dependency tree. Use `npm ci` for a clean, reproducible install and `npm audit` to review dependency advisories. Scoped npm overrides pin patched transitive `cross-spawn` and `ws` versions.

Maintained program code is TypeScript. `npm run typecheck` checks the source without emitting files. `npm run build` clears and recreates `dist/`, and all evaluation commands execute those compiled ESM modules. Build once after installation or TypeScript changes; repeated evaluations reuse that build. For live npm evaluation profiles, Node loads `.env.promptfoo` (committed non-secret defaults) and the optional `.env` before the reporting wrapper starts. The health check loads only optional `.env`; unit tests, the mock entry points and the native report viewer do not load these files themselves. Relative imports of local modules use `.ts`; the compiler rewrites these to `.js` when emitting ESM. Generated JavaScript is ignored by Git.

## Evaluation profiles

| Command | Scope | Target evaluations |
| --- | --- | ---: |
| `npm run test:smoke` | Accuracy; deterministic only | 3 |
| `npm run test:regression` | All baseline cases | 21 |
| `npm run test:security` | Injection and leakage | 6 |
| `npm run test:consistency` | Baseline, 3 repeats by default | 63 |
| `npm run test:compare` | Baseline vs candidate | 42 |
| `npm run test:unit` | Adapter and assertion tests, no model | — |
| `npm run typecheck` | Strict TypeScript check, no generated output | — |
| `npm run build` | Compile all maintained TypeScript into `dist/` | — |
| `npm run test:mock` | Three smoke cases against a deterministic Ollama HTTP mock; no Ollama required | 3 |
| `npm run test:rag` | Three live RAG scenarios using local target and judge | 3 |
| `npm run test:rag:mock` | Three RAG scenarios against a deterministic Ollama HTTP mock; no Ollama required | 3 |
| `npm run test:rest` | Three cases fetched from a test-data REST API; configured live target | 3 |
| `npm run test:rest:mock` | REST data and deterministic target over loopback HTTP; no Ollama required | 3 |

Target evaluations are not identical to HTTP calls: multi-turn tests issue more than one target call and rubric assertions invoke a judge. Reports are written under `reports/<profile>-<timestamp>/`. A failed assertion produces a failed evaluation; CI preserves reports even on failure. Mock results verify wiring, not AI quality.

Profiles use native Promptfoo metadata filters. For example, `npm run test:regression -- --filter-metadata "tags=@multi-turn"` selects a category; `npm run test:regression -- --filter-pattern "^ACC-01"` selects one case by ID. Additional filters are passed directly to Promptfoo; check the resulting case count when combining filters. Use native `--repeat`, `--filter-range` and `--max-concurrency` flags for overrides. RAG and REST have independent configs and tags (`@rag`, `@rest`). See [Execution and script responsibilities](docs/EXECUTION.md).

## Layout

```text
promptfooconfig.yaml       # Composition root: providers, prompts, tests
providers/                 # Typed HTTP adapter and separate judge role
prompts/                   # Baseline and candidate
datasets/                  # Fictional baseline policy and mock fixtures
knowledge/                  # Three fictional RAG policy documents
retrieval/                  # Keyword retrieval and RAG assertions
configs/                    # Independent RAG and REST evaluation profiles
tests/                     # Baseline suites and dynamic RAG / REST cases
assertions/                # Reusable deterministic checks
types/                     # Shared provider, retrieval and scenario contracts
unit/                      # TypeScript assertion and HTTP adapter tests
scripts/                   # Report wrapper, health check and shared mock integration
.github/workflows/         # CI and optional manual live smoke and RAG evaluation
docs/                      # Design, scaling, limitations and RAG guide
```

## RAG example

The independent RAG profile searches three fictional policy documents at runtime, sends retrieved fragments to the configured target, and evaluates retrieval and grounding. The mock profile verifies retrieval-to-HTTP wiring without Ollama; semantic assertions run only in the live profile. See [RAG implementation and assertion details](docs/RAG.md).

## External test data example

After `npm ci` and `npm run build`, run `npm run mock:test-data` in one terminal and `npm run test:rest` in another. The independent profile fetches questions and expectations over HTTP at evaluation time. Run `npm run test:rest:mock` for a self-contained deterministic check. See [REST data-driven testing](docs/REST-TEST-DATA.md).

## Docker

```sh
docker compose up -d ollama
docker compose exec ollama ollama pull qwen3.5:4b-q4_K_M
docker compose run --build --rm evaluation npm run test:smoke
# Copy reports from the named volume using a temporary container:
docker compose run --rm -T --entrypoint tar evaluation -czf - -C /app/reports . > reports.tar.gz
docker compose down
```

If Ollama is already running on port 11434, stop that instance or change the Compose host mapping. The named volumes retain models and reports. The sample uses a mutable Ollama image tag; pin a verified digest before controlled deployment.

Compose connects both roles to its `ollama` service by default. To use different HTTP endpoints or bearer tokens in containers, set `DOCKER_TARGET_API_URL`, `DOCKER_JUDGE_API_URL`, `TARGET_API_TOKEN` and `JUDGE_API_TOKEN` in `.env`; each endpoint must be reachable from the Compose network.

## Further reading

- [How the framework works](docs/How%20It%20Works.md)
- [Docker execution](docs/DOCKER.md)
- [Execution and script responsibilities](docs/EXECUTION.md)
- [AI evaluation metrics](docs/METRICS.md)
- [RAG implementation](docs/RAG.md)
- [REST data-driven testing](docs/REST-TEST-DATA.md)
- [HTTPS/TLS and VPN connectivity](docs/HTTPS-and-VPN.md)
- [Design patterns and maintainability](docs/DESIGN.md)
- [Scaling, execution and limitations](docs/SCALING.md)
- [Test design and judge limitations](tests/README.md)
- [Provider adapter and TypeScript contracts](providers/README.md)

See [LICENSE](LICENSE): recruitment evaluation only; not an open-source license. Dependencies retain their original licenses.
