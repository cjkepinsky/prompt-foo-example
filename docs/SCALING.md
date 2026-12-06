# Scaling and execution

Start with one worker and a small smoke suite. Increase `MAX_CONCURRENCY` only after measuring the target and judge capacity. Use `TEST_REPETITIONS` to sample stochastic behavior (cache disabled), not to make failures disappear. Compare identical datasets across prompt revisions. Track pass rate by category, latency and available token usage, and inspect failure reasons.

Run `npm run typecheck` before review and `npm run build` to generate the runtime modules. Each npm evaluation profile builds first, so clean checkouts do not depend on committed or stale JavaScript. Promptfoo reads only the compiled ESM under `dist/`.

For larger datasets, use independent CI workers with disjoint `TEST_SHARD_RANGE` values. Example on POSIX: `TEST_SHARD_RANGE=0:10 npm run test:regression` and `TEST_SHARD_RANGE=10:21 npm run test:regression`. Ranges are zero-based, end-exclusive, applied after filtering. Aggregate JUnit artifacts in CI; enforce shared API quotas across workers. The included pipeline deliberately uses a single worker. Horizontal execution is a design option, not a measured performance claim or built-in distributed queue.

A live smoke test uses a small model and may fail: the failure is evidence, not automatically a framework defect. Semantic rubrics add cost, variance and judge bias. Calibrate against human-reviewed pass/fail examples before using as a release gate. `test:mock` and `test:rag:mock` are deterministic transport checks and do not measure model quality. The RAG keyword strategy is an educational baseline, not a production retrieval-quality solution.

The included Dockerfile packages an on-demand runner, not an always-on server. A future evaluation service could wrap it with a restricted job API, queue, worker isolation and durable results; none is needed for this example. Do not allow arbitrary untrusted configuration or scripts to execute through such an API.

Out of scope: load/stress testing, server-side sessions, production retrieval tuning, production telemetry and comprehensive adversarial security testing. Use purpose-built tools where appropriate. Model identifiers and the sample container tag are not immutable digests; pin them for reproducible production runs.
