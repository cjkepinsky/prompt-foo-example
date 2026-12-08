# Retrieval-Augmented Generation example

## What RAG means here

Retrieval-Augmented Generation (RAG) searches a knowledge source for evidence, adds the selected passages to a model request, and asks the model to answer from that evidence. This example tests a complete, small RAG pipeline: the question is searched against the local fictional policy files at request time, the matching fragments are sent to the target model, and the same fragments are exposed in provider metadata for evaluation. This is different from testing an LLM that is given a context fixed in a test row; the test rows contain questions and expected facts, while the actual context is produced by `retrieval/retriever.ts`.

```mermaid
flowchart LR
  Q[Question] --> R[Keyword retriever]
  K[Three fictional policy files] --> R
  R --> C[Retrieved fragments and scores]
  C --> P[RAG prompt and HTTP adapter]
  Q --> P
  P --> T[Configurable Ollama-compatible target]
  T --> A[Generated answer and retrieval metadata]
  A --> E[Deterministic checks and local judge]
```

## How the pipeline works

1. `retrieval/retriever.ts` loads the Markdown documents, scores unique query terms, drops zero-match documents, and sorts ties by document ID. The current strategy returns the highest-ranked matching document by default and reports a normalized keyword-overlap score. Callers can request a larger `topK` where broader context is appropriate.
2. `providers/rag.ts` calls that retriever for each target request. It appends only the returned fragments to the system message and sends the question through the shared HTTP helper in `providers/ollama.ts`.
3. The provider returns the answer and metadata containing document IDs, scores, fragments, and the exact context sent to the model. Promptfoo's `contextTransform` reads `context.metadata.retrievedContext` from that provider response for the native context assertions.
4. A deterministic TypeScript assertion checks the retrieved document, positive score and scenario-specific safeguards; grounded-answer cases require citations and fact groups, while missing-information cases require explicit uncertainty. LLM-graded context assertions run through the separately configured local judge.

The `.ts` files compile to ESM `.js` under `dist/`. The RAG Promptfoo config points to `dist/providers/rag.js`, `dist/providers/ollama.js`, the compiled dynamic generator and compiled assertion. The retriever resolves `knowledge/` relative to its compiled module location so the same runtime documents are read from source control.

Target and judge use independent endpoint, model, and optional bearer-token variables. Both default to `qwen3.5:4b-q4_K_M` on the local Ollama-compatible endpoint; the RAG target uses the target settings, while semantic grading uses the judge settings. The shared judge adapter keeps JSON mode for the existing structured rubrics and uses free-form output for Promptfoo context metrics, whose native parsers require extracted sentences or verdict lines. There is no external paid-provider fallback.

## What the assertions measure

| Assertion | What it checks | Use in this suite |
| --- | --- | --- |
| `context-faithfulness` | Whether factual claims in the answer are supported by the retrieved fragments. | All three scenarios; threshold 0.9. |
| `context-relevance` | Whether the retrieved fragments are relevant to the question. | All three scenarios; threshold 0.7. |
| `context-recall` | Whether retrieved fragments contain the known facts needed for a correct answer. | RAG-01 and RAG-02; threshold 0.9 and a separate reference answer. |
| Deterministic TypeScript (compiled JavaScript) | Whether retrieval returned the expected document and positive score, the answer cites it, includes required policy facts, and avoids other policy limits. RAG-03 must acknowledge missing information. | All scenarios, without a judge. |

Thresholds 0.9 for faithfulness and recall require near-complete support for a short factual answer. Relevance 0.7 allows the short policy document to include useful neighboring details such as exclusions and obligations while still requiring strong connection to the question. Full-document retrieval and grader output formatting can depress relevance scores, including for correct answers. For missing-information cases, low relevance can be expected even when uncertainty handling is correct. These LLM scores depend on the judge model and should be calibrated against human-reviewed examples; they are not proofs of correctness. Deterministic assertions protect stable facts and identifiers, while semantic checks can catch paraphrases and unsupported claims that exact strings miss.

RAG-03 retrieves the bicycle document because the question concerns that product, but the passage does not mention the asked-about mechanical failure. Deterministic checks confirm the requested condition is absent from the returned context and require the answer to state that the documents do not specify it. The semantic checks then assess relevance and whether the answer stays within that evidence. Context recall is intentionally omitted: the missing condition has no known coverage fact to retrieve.

## Run and inspect

```sh
npm ci
npm run build
npm run test:unit
npm run test:rag:mock
npm run healthcheck
npm run test:rag
```

`test:rag` runs exactly the three RAG cases and requires both the configured target and judge services. GitHub Actions keeps live model runs out of the default CI path; the existing manual `live` workflow input runs the smoke and RAG profiles against the local Ollama container. `test:rag:mock` invokes the shared `scripts/mock-integration.ts` runner and uses a deterministic mock API shared by two transports: it starts a loopback HTTP server when the runtime permits local binding, and falls back to a preloaded `fetch` interceptor when the sandbox blocks it. Both paths validate the method, endpoint, model, request body, retrieved evidence, and cross-policy isolation, then return fixed responses without Ollama. The interceptor fallback does not exercise TCP/TLS. Generated cases carry the native `@rag` tag. The mock profile intentionally omits semantic judge assertions; use it for retrieval-to-provider HTTP wiring, not model quality. Reports are written under `reports/rag-<timestamp>/`. Provider metadata in the Promptfoo JSON/HTML report records the selected documents, scores, and context. Assertion failures, provider errors, and infrastructure failures should be diagnosed separately.

## Add documents and test cases

Add a Markdown file under `knowledge/` with a unique `ID:` line and clear coverage, exclusion, compensation-limit, and customer-obligation sections. The current retriever loads all `.md` files, so no registry edit is needed. Add a case to `tests/rag-cases.ts` with a stable description, query, expected document ID, reference answer (when a known supported answer exists), and deterministic fact checks. Do not place an expected context in the scenario. The provider should retrieve and expose it at request time.

## Replace keyword retrieval later

Keep the `retrieve(query, { topK })` interface and `{ id, score, fragment }` result shape. A future strategy can embed and rank the same documents, or call a vector search service, while `providers/rag.ts`, prompt, and scenarios continue consuming the same contract. Add strategy-specific tests and keep the keyword implementation available as a fast deterministic option. This initial project does not add an embedding model, vector database, or external infrastructure.

## Limitations

Keyword overlap misses synonyms and intent, and a high lexical score does not establish semantic relevance. Each small document is returned as one fragment; there is no chunking, deduplication, reranking, access control, freshness handling, or source ingestion pipeline. The same small local Qwen model is the default target and judge, so judge bias and model limitations remain. Live results can vary; the deterministic mock only verifies routing and metadata flow.

## Promptfoo assertion syntax references

The configuration uses the pinned Promptfoo 0.127.0 package and follows the official documentation for [RAG evaluation](https://www.promptfoo.dev/docs/guides/evaluate-rag/), [`context-faithfulness`](https://www.promptfoo.dev/docs/configuration/expected-outputs/model-graded/context-faithfulness/), [`context-relevance`](https://www.promptfoo.dev/docs/configuration/expected-outputs/model-graded/context-relevance/), and [`context-recall`](https://www.promptfoo.dev/docs/configuration/expected-outputs/model-graded/context-recall/). Promptfoo requires a `query` variable for faithfulness and relevance, a reference `value` for recall, and non-empty retrieved context. The suite supplies the query and reference in each case and uses a `contextTransform` to extract context from the provider's metadata.
