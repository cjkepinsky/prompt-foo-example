import { readdirSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { type RetrievedDocument } from '../types/index.js';

export interface RetrievalOptions {
  topK?: number;
}

interface KnowledgeDocument {
  id: string;
  content: string;
}

const knowledgeDirectory = resolve(dirname(fileURLToPath(import.meta.url)), '../../knowledge');
const stopWords = new Set([
  'a', 'an', 'and', 'are', 'by', 'does', 'for', 'from', 'how', 'in', 'is', 'it', 'my', 'of', 'on', 'the', 'to',
  'what', 'when', 'with', 'insurance', 'cover', 'covered', 'coverage', 'policy', 'compensation', 'limit', 'limits',
  'claim', 'claims', 'condition', 'conditions'
]);

function tokenize(text: string): string[] {
  return [...new Set(text.toLowerCase().match(/[a-z0-9]+/g) ?? [])];
}

function loadDocuments(): KnowledgeDocument[] {
  const files = readdirSync(knowledgeDirectory).filter((file) => file.endsWith('.md')).sort();
  const documents = files.map((file): KnowledgeDocument => {
    const content = readFileSync(resolve(knowledgeDirectory, file), 'utf8').trim();
    const id = content.match(/^ID:\s*([A-Z0-9-]+)$/m)?.[1];
    if (!id) throw new Error(`Knowledge document is missing an ID: ${file}`);
    return { id, content };
  });
  if (documents.length === 0) throw new Error('Knowledge base contains no Markdown documents');
  if (new Set(documents.map(({ id }) => id)).size !== documents.length) throw new Error('Knowledge document IDs must be unique');
  return documents;
}

const documents = loadDocuments();

/**
 * Keyword retrieval strategy. Keep this interface stable so another strategy can
 * provide the same { id, score, fragment } results without changing callers.
 */
export function retrieve(query: string, { topK = 1 }: RetrievalOptions = {}): RetrievedDocument[] {
  if (typeof query !== 'string' || !query.trim()) throw new TypeError('Retrieval query must be a non-empty string');
  if (!Number.isSafeInteger(topK) || topK < 1) throw new TypeError('topK must be a positive integer');
  const terms = tokenize(query).filter((term) => term.length > 2 && !stopWords.has(term));
  if (terms.length === 0) return [];

  return documents
    .map(({ id, content }): RetrievedDocument => {
      const words = new Set(tokenize(content));
      const matches = terms.filter((term) => [...words].some((word) => word === term || word.startsWith(term)));
      return { id, score: Number((matches.length / terms.length).toFixed(3)), fragment: content };
    })
    .filter(({ score }) => score > 0)
    .sort((left, right) => right.score - left.score || left.id.localeCompare(right.id))
    .slice(0, topK);
}
