# Provider adapter

`ollama.mjs` translates Promptfoo's provider interface into Ollama's HTTP chat contract. It is the only module that knows the target's request and response schema. For another chatbot API, implement the same `id()` / `callApi()` interface, then change the configured provider. A different endpoint URL alone does not make an arbitrary API compatible with Ollama's schema.

The target and judge use independent URL, model and token settings. The judge requests JSON for the existing structured rubrics, but uses free-form output for Promptfoo context assertions, whose native parsers expect extracted sentences or verdict lines. The target receives only the policy, customer question and conversation messages, never expected answers or rubrics. For multi-turn cases the adapter executes preceding user turns and carries forward the actual generated replies. It creates a new local message array per test invocation. This is not a test of server-side session management.


`rag.mjs` uses the same HTTP settings and transport helper while supplying only the fragments returned by `retrieval/retriever.mjs`. It keeps the RAG request free of the baseline policy fixture. Retrieved IDs, scores, fragments and context are returned as provider metadata for deterministic checks and Promptfoo context assertions. The target and semantic judge remain independently configured.
