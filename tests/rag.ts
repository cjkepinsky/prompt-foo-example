import { ragCases } from './rag-cases.ts';
import { type RagAssertion, type RagTestCase } from '../types/index.ts';

const assertionReference = new URL('../retrieval/rag-assertions.js', import.meta.url).href;
const contextTransform = 'context.metadata.retrievedContext';

export default async function generateRagTests(): Promise<RagTestCase[]> {
  const mockMode = process.env.RAG_MOCK === '1';
  return ragCases.map((testCase): RagTestCase => {
    const assertions: RagAssertion[] = [{ type: 'javascript', value: assertionReference }];
    if (!mockMode) {
      assertions.push(
        { type: 'context-faithfulness', contextTransform, threshold: 0.9 },
        { type: 'context-relevance', contextTransform, threshold: 0.7 }
      );
      if (testCase.vars.referenceAnswer) {
        assertions.push({
          type: 'context-recall',
          value: '{{referenceAnswer}}',
          contextTransform,
          threshold: 0.9
        });
      }
    }
    return { ...testCase, metadata: { tags: ['@rag'] }, assert: assertions };
  });
}
