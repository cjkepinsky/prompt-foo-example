# Native Promptfoo execution and script responsibilities

The npm profiles declare native CLI arguments. The YAML configurations define cache, sharing, write and concurrency defaults. Promptfoo performs selection, execution, assertions, repetition, filtering and export.

## Build once

```sh
npm ci
npm run build
# Start the configured target and judge for live evaluations.
npm run test:smoke
npm run test:rag
```

Rebuild after TypeScript changes. CI and the Dockerfile compile explicitly once; evaluation scripts do not compile implicitly. YAML, prompts and REST datasets are read at runtime.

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

Direct CLI calls use Promptfoo's normal history and environment unless explicitly configured. The npm profiles use Node's native `--env-file=.env.promptfoo --env-file-if-exists=.env` to load committed non-secret Promptfoo defaults and optional local settings before starting the wrapper. Shell variables take precedence; `.env` can override file defaults. The wrapper does not parse environment variables. `.env.promptfoo` is included in the Docker image; `.env` and other private env files are excluded.

## Remaining scripts

| Script | Added value |
| --- | --- |
| run.ts | Timestamped JSON/HTML/JUnit exports and exit-code handling; no profile registry or environment-variable parsing. |
| healthcheck.ts | Verifies the configured target and judge through the real custom HTTP adapter. |
| mock-api.ts | Deterministic target server with validation of request bodies and retrieved evidence. |
| mock-fetch.ts | Offline fallback for smoke/RAG when loopback binding is unavailable. |
| mock-integration.ts | Shared lifecycle, request-count verification and cleanup for smoke, RAG and REST. |
| test-data-api.ts | Real local REST test-data server for the dynamic dataset example. |

`npm run report` directly invokes `promptfoo view .promptfoo`; no compilation or environment-file loading is needed by that command. The viewer reads existing local history. The old report wrapper has been removed. Three former integration runners are replaced by one. The native eval flags remain available after npm's `--` separator.

The former custom environment aliases `MAX_CONCURRENCY`, `TEST_SHARD_RANGE` and `TEST_REPETITIONS` are replaced by native Promptfoo flags:

```sh
npm run test:regression -- --max-concurrency 2
npm run test:regression -- --filter-range 0:10
npm run test:consistency -- --repeat 5
```

This preserves the capabilities without custom argument translation. Concurrency defaults to 1 in YAML; the consistency profile defaults to 3 repeats.

After building, run `npm run test:mock`, `npm run test:rag:mock` and `npm run test:rest:mock` to validate integration without a live model. Smoke/RAG can use the fetch interceptor if local binding is denied; REST requires real loopback HTTP. Each integration expects exactly three target requests, with REST also requiring at least one test-data GET. CI checks the timestamped JSON, HTML and JUnit reports and `.promptfoo` history.
