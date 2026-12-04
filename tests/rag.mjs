import { fileURLToPath } from 'node:url';
import { ragCases } from './rag-cases.mjs';

const assertionPath = fileURLToPath(new URL('../retrieval/rag-assertions.mjs', import.meta.url));
const assertionReference = `file://${assertionPath}:validateRagResponse`;
const contextTransform = 'context.metadata.retrievedContext';

export default async function generateRagTests() {
  const mockMode = process.env.RAG_MOCK === '1';
  return ragCases.map((testCase) => {
    const assert = [
      {
        type: 'javascript',
        value: assertionReference
      }
    ];
    if (!mockMode) {
      assert.push(
        { type: 'context-faithfulness', contextTransform, threshold: 0.9 },
        { type: 'context-relevance', contextTransform, threshold: 0.7 }
      );
      if (testCase.vars.referenceAnswer) {
        assert.push({ type: 'context-recall', value: '{{referenceAnswer}}', contextTransform, threshold: 0.9 });
      }
    }
    return { ...testCase, assert };
  });
}
