# HTTPS/TLS and VPN Connectivity

## Overview

The Insurance AI Quality Framework supports HTTP and HTTPS connections to local and remote Ollama-compatible APIs on Windows 11, macOS and Linux. It uses the native Node.js `fetch()` API; no dedicated SSL/TLS or VPN adapter is required for standard connections.

Use a fully patched Node.js release supported by the project: 24.15.0 or later within 24.x, or 26+. SSL is commonly used as a term for encrypted connections, but modern HTTPS uses TLS.

## 1. API configuration

The same `.env` configuration works on all three operating systems. Target and judge endpoints are configured independently and may use different protocols, hosts and models.

```dotenv
TARGET_API_URL=https://chatbot.dev.company.internal/api/chat
TARGET_MODEL=your-target-model
TARGET_API_TOKEN=

JUDGE_API_URL=https://llm.test.company.internal/api/chat
JUDGE_MODEL=your-judge-model
JUDGE_API_TOKEN=

REQUEST_TIMEOUT_MS=120000
```

Optional API tokens are sent as `Authorization: Bearer <token>`. Store real tokens securely and never commit them to the repository.

Both endpoints must implement the Ollama `/api/chat` request and response contract. A different API contract requires adapting the provider; HTTPS alone does not guarantee API compatibility.

## 2. Corporate VPN

Install dependencies (`npm ci`) and compile once (`npm run build`) before running the health check or evaluations. Rebuild after TypeScript changes. Connect to the authorized corporate VPN before running the framework. Node.js uses the operating system's network connectivity and routing, so no VPN-specific framework configuration is normally necessary.

```text
Framework -> Node.js fetch() -> OS networking / VPN -> Internal API
```

Successful connectivity requires:

- A working VPN session and routes to the target and judge networks.
- DNS resolution of internal hostnames and firewall access to the API ports.
- Trusted server certificates and valid API credentials.

For split-tunnel VPNs, verify that both endpoint networks are routed correctly. Docker, WSL and CI runners may have different routing and DNS behavior from the host; validate connectivity from the environment that actually runs the tests.

## 3. TLS certificates

Node.js verifies server certificates by default. Publicly trusted certificates normally require no additional configuration. For an internal CA or corporate TLS inspection, use the organization's approved trust configuration.

### Windows 11 (PowerShell)

Use the Windows system certificate store, if the required CA is installed there:

```powershell
$env:NODE_USE_SYSTEM_CA = "1"
npm run healthcheck
```

Alternatively, provide an approved CA certificate bundle in PEM format:

```powershell
$env:NODE_EXTRA_CA_CERTS = "C:\certs\company-ca.pem"
npm run healthcheck
```

### macOS and Linux (Bash/Zsh)

Use the system trust store (macOS Keychain or the Linux system CA configuration):

```bash
export NODE_USE_SYSTEM_CA=1
npm run healthcheck
```

Alternatively, specify a PEM bundle:

```bash
export NODE_EXTRA_CA_CERTS=/path/to/company-ca.pem
npm run healthcheck
```

Set these variables in the shell or process environment **before starting Node.js**. Do not rely on the framework's `.env` loader for startup-level TLS options. `NODE_USE_SYSTEM_CA` requires a Node.js release that supports it (available in current Node.js 24 LTS and 26). Never disable TLS certificate verification to work around certificate errors.

## 4. Corporate HTTP(S) proxy

If an authorized proxy is required, recent Node.js versions support environment-based proxy configuration for native `fetch()`. Use an up-to-date Node.js 24 LTS or 26 release.

**Windows 11 (PowerShell):**

```powershell
$env:NODE_USE_ENV_PROXY = "1"
$env:HTTPS_PROXY = "http://proxy.company.internal:8080"
$env:NO_PROXY = "localhost,127.0.0.1"
npm run healthcheck
```

**macOS / Linux (Bash/Zsh):**

```bash
export NODE_USE_ENV_PROXY=1
export HTTPS_PROXY=http://proxy.company.internal:8080
export NO_PROXY=localhost,127.0.0.1
npm run healthcheck
```

For HTTP endpoints, configure `HTTP_PROXY` as required. Adjust `NO_PROXY` according to corporate routing policy. Proxy authentication, PAC files and integrated enterprise authentication may require additional configuration. A VPN does not necessarily require a proxy.

## 5. Connectivity checks

After connecting to the VPN, run the following checks from the environment used to execute tests. Replace the example hostname and port with your actual endpoint.

**Windows 11 (PowerShell):**

```powershell
Resolve-DnsName chatbot.dev.company.internal
Test-NetConnection chatbot.dev.company.internal -Port 443
curl.exe -v https://chatbot.dev.company.internal/api/chat
```

**macOS / Linux:**

```bash
nslookup chatbot.dev.company.internal
curl -v https://chatbot.dev.company.internal/api/chat
```

The `curl` command sends a GET request; a valid HTTP error such as 405 may still establish connectivity but does not validate the POST-based chat API. Proxy routing and certificate trust may also differ between `curl` and Node.js.

**Framework-level validation (all operating systems):**

```bash
npm run healthcheck
npm run test:smoke
```

The health check sends actual chat requests to both configured endpoints and validates their responses. The smoke profile then verifies basic target evaluation. Repeat network checks for the judge hostname if different.

| Symptom | Likely area to investigate |
| --- | --- |
| `ENOTFOUND` | DNS or VPN configuration |
| `ECONNREFUSED` / timeout | Service availability, routing, firewall or proxy |
| `SELF_SIGNED_CERT_IN_CHAIN` / `UNABLE_TO_VERIFY_LEAF_SIGNATURE` | TLS trust or incomplete certificate chain |
| HTTP 401 / 403 | Authentication or access permissions |
| HTTP 404 / 405 | Endpoint path or HTTP method |
| Missing `message.content` | Incompatible API response contract |

## 6. Compatibility and limitations

| Capability | Windows 11 | macOS | Linux |
| --- | --- | --- | --- |
| HTTP / HTTPS (TLS) | Supported | Supported | Supported |
| VPN connectivity | OS-dependent | OS-dependent | OS-dependent |
| `.env` and bearer tokens | Supported | Supported | Supported |
| Corporate CA trust | Node.js configuration | Node.js configuration | Node.js configuration |
| Corporate proxy | Conditional | Conditional | Conditional |
| Mutual TLS (mTLS) | Adapter extension | Adapter extension | Adapter extension |

The current provider does not implement client-certificate configuration for mTLS or automatic OAuth 2.0 token acquisition/refresh. Additional authentication requirements may require an adapter extension.

Standard HTTP/HTTPS support and cross-platform execution were verified by reviewing the provider, runner, health check, environment configuration and package scripts in the framework implementation. Actual HTTPS/VPN connectivity in a corporate environment and end-to-end execution on all three operating systems have not been verified. A Windows/macOS/Linux CI matrix can verify cross-platform execution, while corporate VPN and certificate validation require access to the corresponding environment.

## References

- [Node.js CLI and environment variables](https://nodejs.org/api/cli.html)
- [Node.js built-in proxy support](https://nodejs.org/api/http.html#built-in-proxy-support)
- [Provider implementation](../providers/)
- [Environment configuration](../.env.example)
- [Health check scripts](../scripts/)
