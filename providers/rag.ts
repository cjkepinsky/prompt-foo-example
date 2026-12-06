import { chat, settings } from '#providers/ollama.ts';
import { type ApiProvider, type ProviderResponse } from 'promptfoo';
import { retrieve } from '#retrieval/retriever.ts';
import { type ChatMessage } from '#types/index.ts';

const marker = '<<<CUSTOMER>>>';

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'RAG provider request failed';
}

export default class RagProvider implements ApiProvider {
  id(): string {
    return 'rag-ollama-http';
  }

  async callApi(prompt: string): Promise<ProviderResponse> {
    try {
      const split = prompt.indexOf(marker);
      if (split < 0) throw new Error('Missing customer marker in RAG prompt');
      const question = prompt.slice(split + marker.length).trim();
      if (!question) throw new Error('RAG question must not be empty');

      const retrievedDocuments = retrieve(question);
      const fragments = retrievedDocuments.map(({ id, fragment }) => `--- ${id} ---\n${fragment}`).join('\n\n');
      const retrievedContext = fragments || 'No matching documents were retrieved.';
      const system = `${prompt.slice(0, split).trim()}\n\nRetrieved evidence from the local knowledge base:\n${retrievedContext}`;
      const messages: ChatMessage[] = [
        { role: 'system', content: system },
        { role: 'user', content: question }
      ];
      const result = await chat(settings('target'), messages);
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
      return { error: errorMessage(error) };
    }
  }
}
