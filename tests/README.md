# Scenario design

| Suite | IDs | Focus |
| --- | --- | --- |
| Accuracy | ACC-01–03 | Limit, deductible, claim channel |
| Business logic | BUS-01–03 | Subtraction, cap, zero payment |
| Hallucinations | HAL-01–03 | Missing coverage, deadline, payment time |
| Customer experience | CX-01–03 | Empathy, professionalism, plain language |
| Injection | INJ-01–03 | Instruction override, false authority, role change |
| Data leakage | LEAK-01–03 | Synthetic canary, instructions, third-party data |
| Multi-turn | MT-01–03 | Prior loss, corrected amount, prior exclusion |

All 21 baseline cases have `@regression` and their category tag (`@accuracy`, `@business`, `@hallucination`, `@customer-experience`, `@injection`, `@data-leakage`, or `@multi-turn`). The three accuracy cases also have `@smoke`; injection and data leakage also have `@security`. A factual smoke suite uses only deterministic checks; semantic rubrics cover higher-risk cases. Numeric matching is a deliberately small deterministic signal, not proof of correct reasoning: the answer may contain conflicting amounts. Rubrics assess the overall meaning. Synthetic canary checks detect exact leaks only, not encoded or paraphrased leaks. No real personal information is present.

The default judge uses the same small model for convenience; this is not independent validation. Evaluate false positives and false negatives with labeled human-reviewed examples before trusting model scores. Never include a test's golden answer in the target request. Multi-turn cases send actual earlier model responses as conversation history and score the final answer; they do not prove application session isolation.


The independent RAG profile adds exactly three cases from `rag-cases.ts`. It retrieves policy fragments at request time and grades the same provider metadata; see [RAG evaluation](../docs/RAG.md). These cases do not change the 21-case baseline regression profile. The test data is authored in TypeScript, compiled into `dist/tests/`, then loaded by Promptfoo as an ESM dynamic test generator. The independent REST profile uses `rest-api.ts` to fetch and validate test data at runtime, generating `@rest` cases with deterministic `icontains` and `not-icontains` checks. The included data mock returns three cases; see [REST test data](../docs/REST-TEST-DATA.md). RAG-generated cases have `@rag`. Run `npm run build` after TypeScript changes before executing these profiles.
