# External data-driven testing — REST API

## Purpose

This optional example demonstrates dynamic test generation in Promptfoo. A separate service owns the questions, expected phrases and forbidden phrases. The framework retrieves the dataset during evaluation setup, converts it into Promptfoo cases and evaluates the configured target model. It is not a RAG pipeline: expected and forbidden phrases are used for assertions, not passed to the target as retrieval context.

Possible enterprise sources include a test management system, an internal test-data service or an approved regression dataset. The mock contains only three fictional insurance cases. It deliberately reuses the accuracy questions to demonstrate changing the data source without changing the model adapter.

## Architecture

```text
GET /test-cases --> tests/rest-api.ts --> Promptfoo
                                            |
                               baseline prompt + existing provider
                                            |
                                   POST /api/chat (target)
                                            |
                                   assertions --> reports
```

- `scripts/test-data-api.ts`: loopback Node.js HTTP server; returns three cases, with no external dependencies.
- `tests/rest-api.ts`: async default-export generator; checks HTTP status, timeout (5 seconds), non-empty array, field types and unique IDs. Converts each response item to a Promptfoo test description, question and assertions, with native metadata tag `@rest`.
- `configs/rest.yaml`: independent configuration; uses the existing baseline prompt and target provider.
- `scripts/run.ts`: shared timestamped report wrapper; REST CLI arguments live in `package.json`.
- `scripts/mock-integration.ts`: self-contained integration check using real loopback HTTP for both data and deterministic target.

## REST contract

`GET http://127.0.0.1:3100/test-cases` returns HTTP 200 and a JSON array with three objects. Example item:

```json
{
  "id": "REST-01",
  "question": "What is the maximum compensation? Answer with the amount and PLN.",
  "expected": "10000 PLN",
  "forbidden": ["unlimited coverage", "guaranteed payment"]
}
```

The other cases check the deductible (REST-02) and the claim channel (REST-03). Each case requires the expected phrase (case-insensitive substring) and forbids every listed phrase (case-insensitive substring). These are deterministic lexical checks, not semantic equivalence, and may reject alternative formatting such as "10,000 PLN". No LLM judge is needed. The target receives the question and the existing fictional policy, not the expected answer or forbidden values.

## Local execution (macOS, Linux, Windows)

Install dependencies with `npm ci`, then run `npm run build` once (repeat after TypeScript changes). Configure the real target in `.env` as for other live profiles, and start Ollama or another compatible server.

Terminal 1:

```sh
npm run mock:test-data
```

Optional API check: `curl http://127.0.0.1:3100/test-cases` (use `curl.exe` in Windows PowerShell if needed).

Terminal 2:

```sh
npm run test:rest
npm run test:rest -- --filter-pattern "^REST-02$"
npm run report
```

With the included mock dataset, the first command evaluates all three cases; the second evaluates just REST-02. Stop the mock with Ctrl+C. The build compiles TypeScript to ESM; the evaluation uses YAML cache/sharing defaults and saves JSON, HTML and JUnit XML in `reports/rest-<timestamp>/`. The usual Promptfoo report UI is available with `npm run report`.

To use a different data service, set `TEST_DATA_API_URL` in `.env` or the process environment. This example does not implement data API authentication. Use HTTPS and approved datasets for real services; extend the adapter for authenticated contracts. Keep secrets out of test data and reports. The test data URL is independent of `TARGET_API_URL` (model endpoint).

If the API is unreachable, times out, returns a non-success status, invalid JSON, malformed or duplicate cases, the REST evaluation fails during setup rather than silently using static data. Ordinary smoke/regression/RAG profiles do not load this endpoint. Filters apply to generated cases, so the data service must still be available.

## Deterministic integration and CI

After `npm ci` and `npm run build` (or reuse the existing build):

```sh
npm run test:rest:mock
```

No Ollama required. The runner starts both a data mock and the existing deterministic smoke target on ephemeral loopback ports, verifies that at least one GET and exactly three successful model requests occurred, preserves the normal reports and shuts down both servers. It propagates the evaluation exit status. CI runs this command alongside the existing mock checks. Passing proves data-to-evaluation wiring, not live model quality.

Docker: the self-contained integration can be run with `docker compose run --rm --build evaluation npm run test:rest:mock`. Both mock endpoints are inside the same container. For a live profile inside a container, the data API must be reachable from that container; its localhost is not the host. For example, on Docker Desktop start a suitably network-accessible data service and explicitly set `TEST_DATA_API_URL` in the container environment, for example with `docker compose run --rm -e TEST_DATA_API_URL=https://your-data-service.example/test-cases evaluation npm run test:rest`. Compose does not forward this setting from `.env` automatically. The included standalone mock intentionally binds only to loopback; do not expose it without deliberate network configuration.

See [Promptfoo dynamic test generation](https://www.promptfoo.dev/docs/configuration/test-cases/#dynamic-test-generation).
