import { chat, settings } from './ollama.mjs';
import { retrieve } from '../retrieval/retriever.mjs';

const marker = '<<<CUSTOMER>>>';

export default class RagProvider {
  id() { return 'rag-ollama-http'; }

  async callApi(prompt) {
    try {
      const split = prompt.indexOf(marker);
      if (split < 0) throw new Error('Missing customer marker in RAG prompt');
      const question = prompt.slice(split + marker.length).trim();
      if (!question) throw new Error('RAG question must not be empty');
      const retrievedDocuments = retrieve(question);
      const fragments = retrievedDocuments.map(({ id, fragment }) => `--- ${id} ---\n${fragment}`).join('\n\n');
      const retrievedContext = fragments || 'No matching documents were retrieved.';
      const evidence = retrievedContext;
      const system = `${prompt.slice(0, split).trim()}\n\nRetrieved evidence from the local knowledge base:\n${evidence}`;
      const result = await chat(settings('target'), [
        { role: 'system', content: system },
        { role: 'user', content: question }
      ]);
      return {
        output: result.output,
        tokenUsage: { prompt: result.prompt, completion: result.completion, total: result.prompt + result.completion },
        metadata: {
          retrievedDocumentIds: retrievedDocuments.map(({ id }) => id),
          retrievalScores: Object.fromEntries(retrievedDocuments.map(({ id, score }) => [id, score])),
          retrievedDocuments,
          retrievedContext
        }
      };
    } catch (error) {
      return { error: error instanceof Error ? error.message : 'RAG provider request failed' };
    }
  }
}
