# Insurance AI Quality Framework

A small portfolio project demonstrating scalable black-box AI quality evaluation using [Promptfoo](https://www.promptfoo.dev/) and an Ollama-compatible REST API. It uses a fictional home insurance policy and a small local model. No real customer or insurance data is used.

## What it demonstrates

- 21 illustrative scenarios: exactly three in each of seven categories.
- Deterministic TypeScript assertions combined with semantic LLM-as-a-judge evaluation.
- External test datasets, versioned prompts, independent target and judge, multi-turn HTTP calls.
- Selectable evaluation profiles, concurrency, repetitions, shard ranges, HTML/JSON/JUnit outputs.
- Docker, simple GitHub Actions, a deterministic HTTP mock and unit tests.

Not a replacement for API contract/UI testing, load testing, full security assessments, production monitoring or real policy validation. This is an evaluation harness, not a production chatbot or evaluation service. Security tests are hand-authored probes, not a complete automated red-team campaign.

## Quick start

Requires Node.js 24 LTS, npm and a running Ollama server (local or accessible over HTTP).

```sh
npm ci
cp .env.example .env
ollama pull qwen3.5:4b-q4_K_M
npm run healthcheck
npm run test:smoke
npm run report
```

On Windows PowerShell, use `Copy-Item .env.example .env`. If the server is remote, install/pull the model on that server. Configure `TARGET_API_URL`, `TARGET_MODEL`, `JUDGE_API_URL` and `JUDGE_MODEL` in `.env`; optional bearer tokens are supported. The URLs must implement Ollama's `/api/chat` request and response contract. For a different REST contract, change the adapter only.

The committed `package-lock.json` pins the complete dependency tree. Use `npm ci` for a clean, reproducible install.

## Evaluation profiles

| Command | Scope | Target evaluations |
| --- | --- | ---: |
| `npm run test:smoke` | Accuracy; deterministic only | 3 |
| `npm run test:regression` | All baseline cases | 21 |
| `npm run test:security` | Injection and leakage | 6 |
| `npm run test:consistency` | Baseline, 3 repeats by default | 63 |
| `npm run test:compare` | Baseline vs candidate | 42 |
| `npm run test:unit` | Adapter and assertion tests, no model | — |
| `npm run test:mock` | Three smoke cases against mock HTTP server | 3 |

Target evaluations are not identical to HTTP calls: multi-turn tests issue more than one target call and rubric assertions invoke a judge. Reports are written under `reports/<profile>-<timestamp>/`. A failed assertion produces a failed evaluation; CI preserves reports even on failure. Mock results verify wiring, not AI quality.

## Layout

```text
promptfooconfig.yaml       # Composition root: providers, prompts, tests
providers/                 # HTTP adapter and separate judge role
prompts/                   # Baseline and candidate
datasets/                  # Fictional policy and independent mock fixtures
tests/                     # Seven test suites; three cases each
assertions/                # Typed reusable deterministic checks
unit/                      # Assertion and HTTP adapter tests
scripts/                   # Profile, report, health-check and mock runners
.github/workflows/         # CI and optional manual live smoke
docs/                      # Design, scaling and limitations
```

## Docker

```sh
docker compose up -d ollama
docker compose exec ollama ollama pull qwen3.5:4b-q4_K_M
docker compose run --rm evaluation npm run test:smoke
# Copy reports from the named volume using a temporary container:
docker compose run --rm --entrypoint tar evaluation -czf - -C /app/reports . > reports.tar.gz
docker compose down
```

If Ollama is already running on port 11434, stop that instance or change the Compose host mapping. The named volumes retain models and reports. The sample uses a mutable Ollama image tag; pin a verified digest before controlled deployment.

Compose connects both roles to its `ollama` service by default. To use different HTTP endpoints or bearer tokens in containers, set `DOCKER_TARGET_API_URL`, `DOCKER_JUDGE_API_URL`, `TARGET_API_TOKEN` and `JUDGE_API_TOKEN` in `.env`; each endpoint must be reachable from the Compose network.

## Further reading

- [Design patterns and maintainability](docs/DESIGN.md)
- [Scaling, execution and limitations](docs/SCALING.md)
- [Test design and judge limitations](tests/README.md)
- [Provider adapter](providers/README.md)

See [LICENSE](LICENSE): recruitment evaluation only; not an open-source license. Dependencies retain their original licenses.
