# Native Promptfoo execution and script responsibilities

The npm profiles declare native CLI arguments. The YAML configurations define cache, sharing, write and concurrency defaults. Promptfoo performs selection, execution, assertions, repetition, filtering and export.

## Tags

Each baseline case has `@regression` plus its category. Accuracy also has `@smoke`; injection and data leakage also have `@security`. The independent RAG and REST configs generate cases with `@rag` and `@rest`, respectively.

```yaml
metadata:
  tags: ["@regression", "@smoke", "@accuracy"]
```

```sh
npm run test:smoke
npm run test:regression -- --filter-metadata "tags=@business"
npm run test:regression -- --filter-metadata "tags=@security"
npm run test:regression -- --filter-pattern "^ACC-01"
npm run test:rag -- --filter-metadata "tags=@rag"
npm run test:rest -- --filter-metadata "tags=@rest"
```

Metadata filters are native Promptfoo substring matches (case sensitive), not Cucumber tag expressions. IDs remain useful for selecting a single case. RAG and REST stay isolated so ordinary runs do not depend on retrieval or the external test-data endpoint. The regression profile intentionally covers the 21 baseline cases only.

For direct CLI usage, build first; select only the baseline prompt if one evaluation per case is intended:

```sh
npm run build
npx promptfoo eval -c promptfooconfig.yaml --prompts prompts/baseline.txt --filter-metadata "tags=@smoke"
```

Direct CLI calls use Promptfoo's normal history and environment unless explicitly configured; the npm profiles enforce the project's private report directory, telemetry and pass-rate policy. npm pre-scripts compile TypeScript before evaluation. The deterministic mock runner skips redundant compilation when reusing the npm profiles.

## Remaining scripts

| Script | Added value |
| --- | --- |
| run.ts | Timestamped JSON/HTML/JUnit exports, portable process environment and exit-code handling; no profile registry. |
| healthcheck.ts | Verifies the configured target and judge through the real custom HTTP adapter. |
| mock-api.ts | Deterministic target server with validation of request bodies and retrieved evidence. |
| mock-fetch.ts | Offline fallback for smoke/RAG when loopback binding is unavailable. |
| mock-integration.ts | Shared lifecycle, request-count verification and cleanup for smoke, RAG and REST. |
| test-data-api.ts | Real local REST test-data server for the dynamic dataset example. |

The old report wrapper is unnecessary: `npm run report` directly invokes `promptfoo view .promptfoo`. Three former integration runners are replaced by one. The native eval flags remain available after npm's `--` separator.

`MAX_CONCURRENCY`, `TEST_SHARD_RANGE` and `TEST_REPETITIONS` remain supported. The last overrides the configured repeat count for the consistency profile; explicit trailing CLI arguments can override defaults.

Run `npm run test:mock`, `npm run test:rag:mock` and `npm run test:rest:mock` to validate integration without a live model.
