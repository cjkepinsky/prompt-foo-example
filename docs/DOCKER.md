# Docker — execution, configuration and troubleshooting

This guide describes the Docker integration of the Insurance AI Quality Framework v0.3.1. Docker is optional: the framework is a Node.js/TypeScript evaluation harness that communicates with an Ollama-compatible HTTP API. Docker does not change the tests, assertions, retrieval logic or provider contract.

## 1. Why use Docker?

- **Isolation:** run the evaluation harness with its own Linux, Node.js and npm dependencies without relying on the host's Node.js installation.
- **Reproducibility:** build from the same source revision, Dockerfile and npm lockfile; use a consistent runtime for investigating failures.
- **Portability:** use the same commands with Docker Compose on macOS, Windows and Linux.
- **Independent model service:** optionally run a separate Ollama server in a container, or connect to a native/remote server.
- **CI validation:** verify that the framework can be packaged as a Docker image.

Docker does not guarantee identical LLM answers, identical hardware, or exact local/CI parity. The current base image and Ollama image tags are mutable.

## 2. Docker-related files

| File | Purpose |
| --- | --- |
| [Dockerfile](../Dockerfile) | Defines the image of the evaluation framework, not the Ollama image. |
| [compose.yaml](../compose.yaml) | Defines the evaluation and Ollama services, networking, environment variables and persistent volumes. |
| [.dockerignore](../.dockerignore) | Excludes local dependencies, generated code, Git metadata, private environment files (but retains `.env.promptfoo`), reports and Promptfoo state from the image build context. |
| [.env.example](../.env.example) | Documents native endpoint settings and optional Compose-specific overrides. |
| [evaluation.yml](../.github/workflows/evaluation.yml) | Defines the current GitHub Actions jobs. It is not the local Compose configuration. |
| [package.json](../package.json) and [scripts/run.ts](../scripts/run.ts) | Define native Promptfoo CLI profiles and the shared timestamped report wrapper used in both native and container execution. |

### Dockerfile, line by line

| Instruction | Effect |
| --- | --- |
| `FROM node:24-bookworm-slim` | Starts with a Debian-based Linux image and Node.js 24. |
| `WORKDIR /app` | Sets the working directory inside the image. |
| `COPY package*.json ./` | Copies the npm manifests, including the lockfile. |
| `RUN npm ci --no-audit --no-fund` | Installs the locked dependencies, including Promptfoo and TypeScript. |
| `COPY . .` | Copies the project, subject to .dockerignore. |
| `RUN npm run build` | Compiles TypeScript to JavaScript in dist/. |
| `RUN mkdir -p /app/reports && chown -R node:node /app` | Prepares writable directories for the non-root runtime user. |
| `USER node` | Runs the container without root privileges by default. |
| `CMD ["npm", "run", "test:smoke"]` | Defines the default command; it can be overridden at container startup. |

The image contains the framework, not the LLM weights or an Ollama installation. The Dockerfile compiles TypeScript during image creation; runtime npm evaluation scripts reuse that build and do not compile implicitly.

## 3. Where each component runs

| Execution mode | Framework | Model endpoint | Docker usage |
| --- | --- | --- | --- |
| Local native npm / Promptfoo CLI | Host Node.js | Native Ollama or another configured API | None required |
| Local Compose, both services | Evaluation container | Separate Ollama container | Both components |
| Local Compose, external API | Evaluation container | Host or remote API | Framework only |
| GitHub Actions: deterministic | Ubuntu runner's Node.js | Deterministic HTTP mock; unit tests do not require a model | Validate Compose and build the evaluation image |
| GitHub Actions: optional live | Ubuntu runner's Node.js | Ollama container on the runner | Ollama only |

Neither `npm ci`, `npm run test:regression` nor a local `pf eval` / `npx promptfoo eval` command starts Docker by itself. A command runs inside Docker only if its process is launched there.

Native example (requires compatible Node.js, npm and an available API):

```sh
npm ci
npm run build
npm run healthcheck
npm run test:regression -- --filter-pattern '^ACC-01'
```

Prefer the npm profile scripts over a direct Promptfoo CLI invocation when reproducing framework results: build once first; the scripts load `.env.promptfoo` and optional `.env` through Node, select the profile, use YAML cache/sharing defaults and produce timestamped reports.

## 4. Docker Compose architecture

```text
Host machine
  Docker Compose project network
    evaluation                 ollama
    Node.js + Promptfoo  <HTTP> Ollama server + LLM
    /app/reports                /root/.ollama
         |                            |
    reports volume               models volume

  Host 127.0.0.1:11434 -> ollama container port 11434
```

The `evaluation` service is built from the repository. The `ollama` service uses the official `ollama/ollama:latest` image. It is a new, independent Ollama instance, not a copy of the host installation. The host's existing model files are not automatically reused. Download models into the Compose service once; the named `models` volume persists them across container recreation.

The evaluation container is typically short-lived, while the Ollama service remains running. The current Compose file has no dependency or health-check declaration linking these services: starting an evaluation does **not** automatically start Ollama or wait for model readiness.

## 5. Endpoints, environment variables and localhost

Inside a container, `127.0.0.1` means that container itself, not the host and not another container. Compose resolves service names through its internal DNS.

The native .env settings can remain:

```dotenv
TARGET_API_URL=http://127.0.0.1:11434/api/chat
JUDGE_API_URL=http://127.0.0.1:11434/api/chat
```

The evaluation service maps different input variables to its runtime environment:

```yaml
environment:
  TARGET_API_URL: ${DOCKER_TARGET_API_URL:-http://ollama:11434/api/chat}
  JUDGE_API_URL: ${DOCKER_JUDGE_API_URL:-http://ollama:11434/api/chat}
```

| Mode | Effective example API URL |
| --- | --- |
| Native framework, native Ollama | http://127.0.0.1:11434/api/chat |
| Both Compose services | http://ollama:11434/api/chat |
| Compose framework, native Ollama via Docker Desktop | http://host.docker.internal:11434/api/chat |
| Compose framework, remote server | https://your-server.example/api/chat |
| Current GitHub Actions live job | http://127.0.0.1:11434/api/chat |

Compose reads the host `.env` for variable substitution; it does not copy that file into the evaluation image. `.dockerignore` excludes `.env*` except the committed `.env.promptfoo`, which supplies non-secret Promptfoo defaults. The private `.env` is optional inside the container because Compose injects the configured runtime variables.

The current Compose file passes both API URLs, model names, optional bearer tokens, target temperature and request timeout. It does **not** automatically forward every variable in .env (for example NODE_EXTRA_CA_CERTS). Use an explicit `docker compose run -e NAME=value ...` override where appropriate, or extend the Compose configuration deliberately. The npm consistency profile defaults to three repetitions and YAML defaults to one concurrent evaluation; explicit CLI arguments can override these settings.

### Check the effective endpoints

```sh
docker compose config --quiet
docker compose run --rm evaluation printenv TARGET_API_URL JUDGE_API_URL
```

With default Compose settings, both URLs point to `http://ollama:11434/api/chat`. To inspect the entire resolved configuration, use `docker compose config` locally; do not share its output without removing secrets.

### Use a native Ollama installation instead

On Docker Desktop for macOS or Windows, add these variables to the host .env:

```dotenv
DOCKER_TARGET_API_URL=http://host.docker.internal:11434/api/chat
DOCKER_JUDGE_API_URL=http://host.docker.internal:11434/api/chat
```

Ensure the existing native Ollama is running, the model is available and the endpoint is reachable from the container. Host bind settings, firewall and Docker Desktop networking can affect reachability. If necessary, configure Ollama to listen on an appropriate reachable interface; avoid exposing an unauthenticated API to untrusted networks.

Do not start the Compose Ollama service for this configuration. Run only the evaluation service:

```sh
docker compose run --rm evaluation npm run healthcheck
docker compose run --rm evaluation npm run test:smoke
```

On native Linux Docker Engine, host.docker.internal is not necessarily defined. A compatible engine can supply a host mapping with a Compose override:

```yaml
services:
  evaluation:
    extra_hosts:
      - "host.docker.internal:host-gateway"
```

For example, save this as compose.override.yaml locally. The host Ollama must also listen on an address reachable via that gateway; a loopback-only listener is generally not sufficient on native Linux.

On Apple Silicon, native Ollama is usually preferable for performance because it can use Metal acceleration; the standard Linux Ollama container in Docker Desktop on macOS does not have direct Metal GPU access. Windows/Linux GPU acceleration requires a supported platform and additional container GPU configuration, which is not included in the current Compose file.

### Connect to a company or remote API

Set DOCKER_TARGET_API_URL and DOCKER_JUDGE_API_URL to the relevant Ollama-compatible endpoints, and set any required tokens in .env. The target and judge can point to different servers and models. Network reachability, VPN routing, DNS, authentication and trusted TLS certificates must be available **inside** the evaluation container. Host trust stores and private CA files are not automatically copied into the image; configure the container's trust explicitly if required. Do not disable certificate validation to bypass a private CA problem. See [HTTPS and VPN connectivity](HTTPS-and-VPN.md).

## 6. Start the fully containerized environment

Prerequisites: Docker Engine or Docker Desktop with Compose v2; adequate disk space and memory; network access to download the images, npm packages and models on initial setup. Run commands from the repository root.

If native Ollama already occupies host port 11434, stop it before starting the Compose Ollama service, or use the native-endpoint configuration above. Alternatively, deliberately change the host port mapping; the internal service port and URL remain unchanged.

Ensure any DOCKER_*_API_URL overrides from an earlier native/remote configuration have been removed or reset to the Compose Ollama endpoint.

```sh
docker compose up -d ollama
docker compose ps
docker compose exec ollama ollama pull qwen3.5:4b-q4_K_M
docker compose exec ollama ollama list
docker compose run --build --rm evaluation npm run healthcheck
```

If the target and judge use different model names, pull both into the server that will serve them. Wait for the service to become ready if the first request fails during startup. The health check verifies both configured roles, including model availability through actual chat requests.

Then execute:

```sh
docker compose run --rm evaluation
```

This command creates a one-off evaluation container (building the image if needed), executes the Dockerfile's default smoke profile, and removes that container when the command exits. It retains the image, the named reports volume and any running Ollama service. Only three accuracy scenarios are selected by default. This is not a full regression run.

## 7. Run tests and investigate flaky cases

Use the following commands after verifying endpoint readiness.

| Profile | Docker command | Default scope |
| --- | --- | --- |
| Smoke | `docker compose run --rm evaluation` | 3 accuracy cases |
| Regression | `docker compose run --rm evaluation npm run test:regression` | 21 baseline cases |
| Security | `docker compose run --rm evaluation npm run test:security` | 6 cases |
| RAG | `docker compose run --rm evaluation npm run test:rag` | 3 independent cases |
| Consistency | `docker compose run --rm evaluation npm run test:consistency` | 21 cases, 3 repeats by default |
| Compare | `docker compose run --rm evaluation npm run test:compare` | 21 cases against each of two prompts |
| Unit | `docker compose run --rm evaluation npm run test:unit` | No LLM required |
| Mock | `docker compose run --rm evaluation npm run test:mock` | 3 deterministic smoke cases |
| RAG mock | `docker compose run --rm evaluation npm run test:rag:mock` | 3 deterministic RAG cases |
| REST mock | `docker compose run --rm evaluation npm run test:rest:mock` | 3 cases using real loopback data and target mocks |
| REST live | `docker compose run --rm -e TEST_DATA_API_URL=https://your-data-service.example/test-cases evaluation npm run test:rest` | Cases from the reachable configured data API; model endpoint must also be available |
| Type check | `docker compose run --rm evaluation npm run typecheck` | No LLM required |

### One specific regression case

```sh
docker compose run --rm evaluation npm run test:regression -- --filter-pattern '^ACC-01'
```

ACC-01 is the maximum-compensation case. The filter is a regular expression matching the test description, which includes text after the ID (e.g. ACC-01 | Maximum compensation). Do not use ^ACC-01$ for this description. npm's `--` forwards the following arguments to the framework runner and Promptfoo.

For a category, use `'^ACC-'` instead. For a RAG case, use the RAG profile, not regression.

### Repeat a single flaky case twenty times

```sh
docker compose run --rm evaluation npm run test:regression -- --filter-pattern '^ACC-01' --repeat 20
```

The YAML configuration disables the Promptfoo cache, so each repeated evaluation makes fresh model requests. Multi-turn and judge-based evaluations can make multiple HTTP calls per evaluation. Keep concurrency, target temperature, prompts, model digest, judge and input data constant when comparing results. Distinguish transport errors from assertion failures and record the pass rate and response variation.

### Rebuild after changing source code

```sh
docker compose run --build --rm evaluation npm run test:regression -- --filter-pattern '^ACC-01'
```

Alternatively run `docker compose build evaluation` once before a series of tests. Source code is copied into the image at build time; it is not mounted from the host. Running without --build can reuse an older image; runtime npm commands reuse the compiled TypeScript included in the image.

The commands above use a shell-style single-quoted regex, suitable for Bash, Zsh and PowerShell. For Windows cmd.exe use double quotes instead.

## 8. GitHub Actions and local/CI parity

The existing [workflow](../.github/workflows/evaluation.yml) contains two jobs.

### deterministic (push, pull request and manual runs)

On ubuntu-latest, the workflow installs Node.js 24, then runs:

```sh
npm ci --no-audit --no-fund
npm run typecheck
npm run build
npm run test:unit
npm run test:mock
npm run test:rag:mock
npm run test:rest:mock
# CI also checks the three report formats and the .promptfoo directory.
docker compose config --quiet
docker build --tag insurance-ai-quality-framework:test .
```

The tests run directly on the runner, without a real LLM. Docker is used to validate Compose and build the image; the job does not run the image. Mock reports are uploaded from the runner's reports/ directory. To reproduce these steps locally, execute the same commands with a compatible Node.js version, ideally on Linux.

### live (manual workflow dispatch with live enabled)

The runner installs Node.js and npm dependencies, starts only an Ollama container, waits for its API, and pulls the model:

```sh
docker run -d --name ollama -p 127.0.0.1:11434:11434 ollama/ollama:latest
docker exec ollama ollama pull qwen3.5:4b-q4_K_M
npm run build
npm run healthcheck
npm run test:smoke
npm run test:rag
```

The actual workflow includes a readiness polling loop before pulling the model. The framework runs natively on the Ubuntu runner and accesses the published loopback port. Live reports are uploaded from the runner. There is no full live regression job at present.

To approximate this topology locally, run the Compose Ollama service and the native npm test commands (with the loopback API configured). This is not identical to the Ubuntu runner if the local operating system, CPU architecture or runtime versions differ.

### Future containerized regression job (not implemented)

For genuine framework-environment parity, a future CI job could start the Compose Ollama service, pull the model, check readiness and invoke the same command locally and in CI:

```sh
docker compose run --build --rm evaluation npm run test:regression
```

It would also need to export reports from the Docker volume, upload them even when tests fail, and clean up containers. Pin the base image digest, Node.js runtime, Ollama image digest, target and judge model digests, lockfile, source revision and evaluation settings. Account for CPU/GPU differences (e.g. ARM64 on Apple Silicon versus x86-64 on a typical hosted Ubuntu runner). Even with matching images and inputs, LLM responses need not be deterministic.

This guide documents that option without changing the existing workflow.

## 9. Reports, logs and cleanup

The runner writes JSON, HTML and JUnit results to reports/<profile>-<timestamp>/. Under Compose this is /app/reports in the named reports volume, not automatically the host reports/ directory.

List or export reports from a temporary container:

```sh
docker compose run --rm --entrypoint ls evaluation -l /app/reports
docker compose run --rm -T --entrypoint tar evaluation -czf - -C /app/reports . > reports.tar.gz
```

Extract the archive locally with `tar -xzf reports.tar.gz` in a chosen output directory. Use a binary-safe shell for redirection (Bash, Zsh, cmd.exe or modern PowerShell 7.4+); older PowerShell can corrupt binary stdout redirection. The exported archive can contain earlier evaluations as well as the latest run.

The .promptfoo state directory is not mounted persistently in the current Compose file. Export needed diagnostic information before removing a container, or explicitly configure a suitable mount when persistent Promptfoo state is required. Native and CI report directories are separate from the Compose reports volume.

```sh
docker compose logs --tail=100 ollama
docker compose ps -a
docker compose stop ollama
docker compose down
```

The last command removes project containers and networks but preserves named volumes. Do not use `docker compose down -v` unless you intend to delete the stored models **and** reports. Export important results first. Keep reports containing prompts, responses or configuration confidential.

## 10. Troubleshooting

| Symptom | Likely explanation and action |
| --- | --- |
| Only 3 tests execute | The default Dockerfile command selects smoke. Override it with npm run test:regression for 21 baseline cases. |
| All tests report fetch failed | Check service startup, effective endpoint, network/DNS, port, VPN/TLS and model health. This is a provider/transport error, not evidence that the LLM failed business assertions. |
| .env not found inside the container | Expected for the private .env: Compose injects runtime variables; committed .env.promptfoo must still be present. |
| Host port 11434 is already allocated | A native Ollama or another process may be using it. Stop the conflicting service or deliberately use a different host port or external endpoint. |
| Model not found / HTTP error | Verify the model name and pull it into the actual server being tested; native and Compose models are separate. Check authentication and server response. |
| Recent code changes are not visible | Rebuild evaluation with --build or docker compose build evaluation. |
| No matching tests | Check the selected profile, the full test description and regex. Use ^ACC-01 rather than an end-anchored ID. |
| Unexpectedly slow model responses | Inspect CPU/GPU support and memory. Consider native Ollama on macOS and adjust REQUEST_TIMEOUT_MS only if justified. |
| Reports missing from the host | Export the reports named volume; it is not a host directory mount. |

A minimal diagnostic sequence for the default two-service topology:

```sh
docker compose ps -a
docker compose logs --tail=100 ollama
docker compose exec ollama ollama list
docker compose run --rm evaluation printenv TARGET_API_URL JUDGE_API_URL
docker compose run --rm evaluation npm run healthcheck
docker compose run --rm evaluation npm run test:regression -- --filter-pattern '^ACC-01'
```

If Ollama is not running, start it first as described in section 6. The health check can expose an underlying connection error code, such as ECONNREFUSED. If health checks succeed but a test fails, inspect the test's actual assertions and generated reports rather than rebuilding the infrastructure blindly.

## 11. Recommended daily workflow

Use native execution for quick development and IDE debugging. Use the evaluation image when investigating environment-dependent behavior or validating the distributable framework. On macOS, consider keeping model inference native for GPU performance. Use the deterministic CI job for wiring and unit checks; use live evaluation for model behavior. Keep the distinction between an image build, a mock evaluation and a live regression explicit.

The configuration and examples in this guide are based on the v0.3.1 source files; documenting a command is not evidence that it has been executed on every supported OS or that the current CI runs a containerized regression.
