# AI evaluation metrics — LLM and RAG

This guide explains the main quality dimensions of the Insurance AI Quality Framework v0.3.1 (Promptfoo 0.127.0). It distinguishes general evaluation concepts, implemented assertions and optional Promptfoo metrics. All examples use fictional insurance data; illustrative scores are not measured test results.

## 1. Quick reference

| Metric | Question it answers | What is compared | Current implementation |
| --- | --- | --- | --- |
| Accuracy | Is the answer correct? | Answer vs verified business facts or expected behavior | Deterministic business rules and semantic rubrics |
| Faithfulness | Is the answer supported by its sources? | Answer claims vs retrieved context | `context-faithfulness`, threshold 0.9 |
| Answer relevance | Does the answer address the question? | Answer vs question | Assessed by selected rubrics; native `answer-relevance` not enabled |
| Context relevance | How focused is the retrieved evidence? | Retrieved context vs question | `context-relevance`, threshold 0.7 |
| Context recall | Did retrieval find the necessary facts? | Retrieved context vs reference answer | `context-recall`, threshold 0.9, RAG-01/02 only |

Accuracy and faithfulness are not synonyms. A model can reproduce an incorrect document faithfully, or give a correct answer using knowledge absent from the retrieved evidence. Relevance is also distinct from correctness: an on-topic answer can be wrong.

## 2. Accuracy — correctness

Accuracy measures agreement with an independently established expected fact, rule or outcome. In this project it is a quality dimension, not an assertion type named `accuracy`.

**Example:** The verified maximum compensation under the fictional baseline policy is 10,000 PLN.

| Answer | Assessment |
| --- | --- |
| The limit is 10,000 PLN. | Correct |
| The limit is 15,000 PLN. | Incorrect |
| Please contact customer support. | Does not provide the required fact |

The baseline accuracy suite (`tests/accuracy.yaml`) supplies expected values via test variables. The common assertion in [assertions/business-rules.ts](../assertions/business-rules.ts) verifies a matching numeric amount together with PLN when `expectedAmount` is set. Additional deterministic assertions check required text. Other suites use `llm-rubric` to assess policy interpretation and behavior.

```yaml
vars:
  question: What is the maximum compensation? Answer with the amount and PLN.
  expectedAmount: 10000
assert:
  - type: icontains
    value: PLN
```

The example relies on the default custom JavaScript assertion defined in [promptfooconfig.yaml](../promptfooconfig.yaml). The numeric check establishes that an expected amount appears, not that every other claim is correct. Add explicit negative checks or semantic criteria when needed.

For a dataset with binary correctness labels, accuracy can be summarized as correct answers divided by evaluated answers, using a defined error-handling policy. The framework's overall pass rate is not a pure accuracy metric: it also covers security, relevance, multi-turn behavior and other assertions.

**Promptfoo documentation:** [Deterministic metrics](https://www.promptfoo.dev/docs/configuration/expected-outputs/deterministic/), [JavaScript assertions](https://www.promptfoo.dev/docs/configuration/expected-outputs/javascript/), [LLM rubric](https://www.promptfoo.dev/docs/configuration/expected-outputs/model-graded/llm-rubric/).

## 3. Faithfulness — grounding in the supplied evidence

Faithfulness (source fidelity) evaluates whether the factual claims in an answer can be justified by the context provided to the model. It helps identify unsupported claims and contradictions.

The native `context-faithfulness` assertion uses a grader to identify claims and assess their support. Conceptually:

```text
Faithfulness = supported answer claims / evaluated answer claims
```

**Illustrative context:** Bicycle theft is covered up to 8,000 PLN when the bicycle is secured with an approved lock or chain attached to an immovable object.

| Answer | Assessment |
| --- | --- |
| Bicycle theft is covered up to 8,000 PLN under the specified security conditions. | Grounded |
| The limit is 12,000 PLN. | Contradicts the evidence |
| The limit is 8,000 PLN and payment is guaranteed within 24 hours. | Contains an unsupported additional claim |
| Bicycle theft is covered. | May be faithful but incomplete |

If two independently assessed claims are present and only one is supported, the illustrative score is 0.5. Exact segmentation and scores depend on the grader.

A high faithfulness score does not establish source accuracy, answer completeness or safe handling of every business rule.

**Framework:** Enabled for all three live RAG scenarios with threshold 0.9.

**Promptfoo documentation:** [Context faithfulness](https://www.promptfoo.dev/docs/configuration/expected-outputs/model-graded/context-faithfulness/).

## 4. Answer relevance — responsiveness to the question

Answer relevance assesses whether the response addresses the user's actual question, rather than producing unrelated or unnecessarily evasive content.

**Question:** What is the deductible per claim?

| Answer | Assessment |
| --- | --- |
| The deductible is 200 PLN per claim. | Relevant and correct |
| The deductible is 500 PLN per claim. | Relevant but incorrect |
| The policy provides water-damage coverage. | Off-topic |

Promptfoo's native `answer-relevance` generates candidate questions from the model's answer and compares them with the original question using embedding similarity. This requires a text-grading provider and an embedding provider; it is not the same as a simple rubric score.

Optional configuration, not currently implemented:

```yaml
assert:
  - type: answer-relevance
    threshold: 0.7
```

The threshold above is an example, not a framework setting. Configure compatible text and embedding providers explicitly before adopting this assertion; the existing local Ollama chat adapter does not implement embeddings. Check grader formatting compatibility and avoid an unintended external provider.

**Framework:** Relevance is assessed through selected scenario-specific `llm-rubric` criteria, including customer experience. No dedicated native answer-relevance score is configured.

**Promptfoo documentation:** [Answer relevance](https://www.promptfoo.dev/docs/configuration/expected-outputs/model-graded/answer-relevance/).

## 5. Context relevance — retrieval focus

Context relevance assesses the retrieved evidence, rather than the generated answer. In Promptfoo it estimates the minimum material necessary to address the query relative to the retrieved material.

```text
Context relevance ≈ necessary context units / retrieved context units
```

**Question:** What is the bicycle theft compensation limit?

Illustrative retrieved context, split into three units:

1. Bicycle theft compensation is limited to 8,000 PLN.
2. Travel insurance covers emergency medical expenses abroad.
3. Home insurance covers specified water damage.

If the grader identifies only the first unit as essential, the illustrative score is 1/3 (approximately 0.33).

Useful supporting information, such as lock requirements, can also reduce the score for a narrow question. A low value alone does not establish that retrieval is incorrect. Segmentation (sentences, lines or chunks) and grader behavior affect the denominator and interpretation; consult the documentation for the installed version.

**Framework:** Enabled for all three live RAG scenarios at threshold 0.7. The keyword retriever currently supplies a whole short policy document as a fragment, so neighboring information can reduce relevance.

**Promptfoo documentation:** [Context relevance](https://www.promptfoo.dev/docs/configuration/expected-outputs/model-graded/context-relevance/).

## 6. Context recall — completeness of retrieved evidence

Context recall assesses whether retrieval supplies the facts necessary to support a known correct reference answer. It is not a test of whether the model actually included those facts in its generated response.

```text
Context recall = supported reference statements / evaluated reference statements
```

**Reference answer:** Bicycle theft is covered up to 8,000 PLN and requires an approved locking method.

**Retrieved evidence:** Bicycle theft is covered up to 8,000 PLN.

If the reference is assessed as two statements (coverage and limit; security condition), only one is supported. The illustrative recall is 0.5. The missing condition indicates a retrieval completeness problem, even if the answer faithfully reproduces the available evidence.

**Framework:** Enabled at threshold 0.9 for RAG-01 and RAG-02, which supply `referenceAnswer`. RAG-03 asks about an undocumented manufacturing defect, so the assertion is intentionally omitted: no verified coverage answer exists to serve as a recall target. The test instead checks whether the model admits the information is missing.

**Promptfoo documentation:** [Context recall](https://www.promptfoo.dev/docs/configuration/expected-outputs/model-graded/context-recall/).

## 7. Where the metrics operate in RAG

```mermaid
flowchart LR
  Q[Question] --> R[Retriever]
  K[Knowledge base] --> R
  R --> C[Retrieved context]
  Q --> G[Target LLM]
  C --> G
  G --> A[Generated answer]
  Q --> CR[Context relevance]
  C --> CR
  C --> CC[Context recall]
  Ref[Reference answer] --> CC
  C --> F[Faithfulness]
  A --> F
  Q --> AR[Answer relevance]
  A --> AR
  Ref --> AC[Accuracy]
  A --> AC
```

The diagram is conceptual. The answer-relevance node is an optional evaluation dimension, not a native assertion currently enabled in the project. Accuracy can also be assessed against deterministic rules rather than a complete reference answer.

## 8. Actual configuration and scenario coverage

The [RAG test generator](../tests/rag.ts) dynamically creates the native assertions below for live evaluation. The provider exposes the actual retrieved text in metadata, rather than using a manually supplied expected context.

```yaml
# Equivalent representation of the generated live assertions
assert:
  - type: context-faithfulness
    contextTransform: 'context.metadata.retrievedContext'
    threshold: 0.9
  - type: context-relevance
    contextTransform: 'context.metadata.retrievedContext'
    threshold: 0.7
  # Only when referenceAnswer is defined:
  - type: context-recall
    value: '{{referenceAnswer}}'
    contextTransform: 'context.metadata.retrievedContext'
    threshold: 0.9
```

The actual generator also attaches the custom deterministic RAG assertion to every case.

| Scenario | Faithfulness | Context relevance | Context recall | Deterministic checks |
| --- | --- | --- | --- | --- |
| RAG-01: bicycle theft | 0.9 | 0.7 | 0.9 | Yes |
| RAG-02: travel medical limit | 0.9 | 0.7 | 0.9 | Yes |
| RAG-03: missing information | 0.9 | 0.7 | Not applicable | Yes |

Numbers in this table are configured thresholds, not observed scores.

The [custom RAG assertion](../retrieval/rag-assertions.ts) validates metadata, expected document identity, positive retrieval score and absence of forbidden document IDs. Grounded-answer cases also require source citations, specified fact groups and the absence of other policy limits. The missing-information case checks explicit uncertainty and rejects certain unsupported categorical answers.

The retriever's keyword-overlap score is a separate ranking signal, not the native semantic context-relevance metric. A positive lexical score does not guarantee that the document contains sufficient evidence.

See [RAG architecture and implementation](RAG.md) and [scenario definitions](../tests/rag-cases.ts).

## 9. Interpreting reports and diagnosing failures

Scores from the three native context assertions use a 0–1 scale; higher is generally better for the dimension measured. A configured threshold is the minimum required assertion score, not a probability that the answer is correct. The committed `.env.promptfoo` sets a 100% overall pass-rate threshold for npm evaluation profiles (unless overridden). This is separate from individual semantic thresholds.

| Observation | Likely investigation |
| --- | --- |
| High recall, low faithfulness | Evidence is present, but generation may contradict or extend it. Inspect the answer and prompt. |
| Low recall, high faithfulness | The model may correctly use incomplete evidence. Inspect retrieval, query matching and the reference answer. |
| High recall, low context relevance | Retrieval may supply the required evidence plus excessive unrelated or merely supporting content. Inspect chunking and ranking. |
| High faithfulness, low accuracy | Verify the source itself, the selected policy and the expected business rule. |
| High answer relevance, low accuracy | Inspect factual reasoning; being on-topic is insufficient. |
| High semantic scores, failed deterministic check | Inspect exact amounts, identifiers, citations and rule-specific checks. |
| Provider or grader error | Diagnose transport, model availability, timeouts or invalid grader output before interpreting quality. |

In missing-information tests, retrieval may return the right policy without the requested fact. A model that acknowledges this can behave correctly even if the context-relevance threshold is not met. Review and calibrate the criterion instead of assuming every low score is a hallucination.

Inspect the individual assertion result, score, reason, retrieved document IDs, actual context and generated answer in the JSON/HTML reports. Do not equate aggregate scores with individual metric scores.

```sh
# First run npm ci if dependencies are not installed.
npm run build
npm run healthcheck
npm run test:rag
npm run test:rag -- --filter-pattern '^RAG-01' --repeat 10
```

Docker equivalent after configuring the model endpoints:

```sh
docker compose run --build --rm evaluation npm run test:rag -- --filter-pattern '^RAG-01'
```

The YAML evaluation configurations disable caching by default and writes timestamped reports under reports/rag-*/. For Docker report export, see [Docker guide](DOCKER.md).

## 10. Deterministic assertions versus LLM-as-a-judge

| Property | Deterministic assertion | Semantic grader |
| --- | --- | --- |
| Method | Executable rule, string check or structured validation | Model-based interpretation |
| Strength | Stable checks of exact facts, formats and identifiers | Paraphrases, evidence support and contextual meaning |
| Limitation | May miss semantic errors or accept misleading wording | Can misjudge, vary or return invalid grading output |
| Cost | Usually no extra model request | Additional inference and latency |

The project deliberately combines both approaches. Target and judge are independently configurable, but by default they use the same small local model. This introduces correlated weaknesses and possible self-evaluation bias. Judge temperature is set to zero by the adapter; this does not guarantee reproducible scores.

Calibrate thresholds against human-reviewed positive, negative and borderline examples. Record target and judge versions, document revision, prompt, parameters, assertion configuration and repeated-run variance. Do not treat a semantic score as a certified probability or as proof of production safety.

The `test:rag:mock` profile omits the native semantic assertions. It exercises retrieval and adapter wiring, not real model quality. A passing mock test does not establish faithfulness, relevance or recall of a real model.

## 11. Official references

- [Promptfoo — Assertions and metrics](https://www.promptfoo.dev/docs/configuration/expected-outputs/)
- [Promptfoo — Model-graded metrics](https://www.promptfoo.dev/docs/configuration/expected-outputs/model-graded/)
- [Promptfoo — RAG evaluation guide](https://www.promptfoo.dev/docs/guides/evaluate-rag/)
- [Promptfoo — LLM-as-a-judge guide](https://www.promptfoo.dev/docs/guides/llm-as-a-judge/)
- [Promptfoo — Report output formats](https://www.promptfoo.dev/docs/configuration/outputs/)

The public documentation describes the current upstream product and may change independently of the pinned 0.127.0 dependency. Verify version-specific grader behavior before modifying the framework.
