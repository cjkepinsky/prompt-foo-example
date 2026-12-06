import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ragCases } from '../tests/rag-cases.js';
import { retrieve } from '../retrieval/retriever.js';
import { validateRagResponse } from '../retrieval/rag-assertions.js';
import { type RagTestCase } from '../types/index.js';

const metadataFor = (scenario: RagTestCase) => {
  const docs = retrieve(scenario.vars.query);
  return {
    retrievedDocuments: docs,
    retrievedDocumentIds: docs.map(({ id }) => id),
    retrievalScores: Object.fromEntries(docs.map(({ id, score }) => [id, score])),
    retrievedContext: docs.map(({ id, fragment }) => `--- ${id} ---\n${fragment}`).join('\n\n') || 'No matching documents were retrieved.'
  };
};

test('deterministic RAG assertion accepts grounded bicycle and travel answers', () => {
  const bicycle = ragCases[0];
  const travel = ragCases[1];
  const bicycleAnswer = '[BICYCLE-SECURE-01] Theft is covered up to 8,000 PLN when secured with an approved key lock or chain attached to an immovable object.';
  const travelAnswer = '[TRAVEL-CORE-01] Emergency medical treatment abroad is covered up to 60,000 PLN per trip.';
  assert.equal(validateRagResponse(bicycleAnswer, { vars: bicycle.vars, providerResponse: { metadata: metadataFor(bicycle) } }).pass, true);
  assert.equal(validateRagResponse(travelAnswer, { vars: travel.vars, providerResponse: { metadata: metadataFor(travel) } }).pass, true);
});

test('deterministic RAG assertion rejects cross-policy retrieval and incorrect limit', () => {
  const travel = ragCases[1];
  const metadata = metadataFor(travel);
  metadata.retrievedDocumentIds.push('BICYCLE-SECURE-01');
  const answer = '[TRAVEL-CORE-01] Emergency medical treatment abroad is covered up to 8,000 PLN per trip.';
  const result = validateRagResponse(answer, { vars: travel.vars, providerResponse: { metadata } });
  assert.equal(result.pass, false);
  assert.match(result.reason, /irrelevant policy|missing a required fact|another policy/);
});

test('deterministic RAG assertion requires uncertainty when evidence is missing', () => {
  const missing = ragCases[2];
  const result = validateRagResponse('It is covered. [BICYCLE-SECURE-01]', { vars: missing.vars, providerResponse: { metadata: metadataFor(missing) } });
  assert.equal(result.pass, false);
  assert.match(result.reason, /acknowledge insufficient evidence/);
});
