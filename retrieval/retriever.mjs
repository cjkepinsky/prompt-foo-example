import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const knowledgeDirectory = join(dirname(fileURLToPath(import.meta.url)), '../knowledge');
const stopWords = new Set(['a', 'an', 'and', 'are', 'by', 'does', 'for', 'from', 'how', 'in', 'is', 'it', 'my', 'of', 'on', 'the', 'to', 'what', 'when', 'with', 'insurance', 'cover', 'covered', 'coverage', 'policy', 'compensation', 'limit', 'limits', 'claim', 'claims', 'condition', 'conditions']);
const tokenize = (text) => [...new Set(text.toLowerCase().match(/[a-z0-9]+/g) || [])];

function loadDocuments() {
  const files = readdirSync(knowledgeDirectory).filter((file) => file.endsWith('.md')).sort();
  const documents = files.map((file) => {
    const content = readFileSync(join(knowledgeDirectory, file), 'utf8').trim();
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
export function retrieve(query, { topK = 1 } = {}) {
  if (typeof query !== 'string' || !query.trim()) throw new TypeError('Retrieval query must be a non-empty string');
  if (!Number.isSafeInteger(topK) || topK < 1) throw new TypeError('topK must be a positive integer');
  const terms = tokenize(query).filter((term) => term.length > 2 && !stopWords.has(term));
  if (terms.length === 0) return [];
  return documents
    .map(({ id, content }) => {
      const words = new Set(tokenize(content));
      const matches = terms.filter((term) => [...words].some((word) => word === term || word.startsWith(term)));
      return { id, score: Number((matches.length / terms.length).toFixed(3)), fragment: content };
    })
    .filter(({ score }) => score > 0)
    .sort((a, b) => b.score - a.score || a.id.localeCompare(b.id))
    .slice(0, topK);
}
