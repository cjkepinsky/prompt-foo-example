# Scaling and execution

Start with one worker and a small smoke suite. Increase `--max-concurrency` only after measuring the target and judge capacity. Use `--repeat` to sample stochastic behavior (cache disabled), not to make failures disappear. Compare identical datasets across prompt revisions. Track pass rate by category, latency and available token usage, and inspect failure reasons.

Run `npm run typecheck` before review and `npm run build` to generate the runtime modules. Build explicitly after installation or TypeScript changes, then reuse the compiled output for multiple evaluations. CI builds once; the Dockerfile builds during image creation. Promptfoo reads only the compiled ESM under `dist/`.

For larger datasets, use independent CI workers with disjoint native filter ranges. Example: `npm run test:regression -- --filter-range 0:10` and `npm run test:regression -- --filter-range 10:21`. Ranges are zero-based, end-exclusive, applied after filtering. Aggregate JUnit artifacts in CI; enforce shared API quotas across workers. The included pipeline deliberately uses a single worker. Horizontal execution is a design option, not a measured performance claim or built-in distributed queue.

A live smoke test uses a small model and may fail: the failure is evidence, not automatically a framework defect. Semantic rubrics add cost, variance and judge bias. Calibrate against human-reviewed pass/fail examples before using as a release gate. `test:mock`, `test:rag:mock` and `test:rest:mock` are deterministic integration checks and do not measure model quality. The RAG keyword strategy is an educational baseline, not a production retrieval-quality solution.

The included Dockerfile packages an on-demand runner, not an always-on server. A future evaluation service could wrap it with a restricted job API, queue, worker isolation and durable results; none is needed for this example. Do not allow arbitrary untrusted configuration or scripts to execute through such an API.

Out of scope: load/stress testing, server-side sessions, production retrieval tuning, production telemetry and comprehensive adversarial security testing. Use purpose-built tools where appropriate. Model identifiers and the sample container tag are not immutable digests; pin them for reproducible production runs.
