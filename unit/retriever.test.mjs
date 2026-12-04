import { test } from 'node:test';
import assert from 'node:assert/strict';
import { retrieve } from '../retrieval/retriever.mjs';

test('bicycle theft query retrieves only the bicycle policy with a deterministic score', () => {
  const first = retrieve('Does bicycle insurance cover bicycle theft?');
  const second = retrieve('Does bicycle insurance cover bicycle theft?');
  assert.deepEqual(first, second);
  assert.equal(first[0].id, 'BICYCLE-SECURE-01');
  assert.equal(first.length, 1);
  assert.ok(first[0].score > 0);
  assert.match(first[0].fragment, /approved key lock or chain attached to an immovable object/i);
});

test('travel query does not retrieve home or bicycle policy limits', () => {
  const results = retrieve('Does travel insurance cover emergency medical expenses abroad, and what is the compensation limit?');
  assert.deepEqual(results.map(({ id }) => id), ['TRAVEL-CORE-01']);
  assert.match(results[0].fragment, /60,000 PLN/);
});

test('unknown bicycle condition retrieves relevant policy without inventing evidence', () => {
  const results = retrieve('Does bicycle insurance cover mechanical failure caused by an internal manufacturing defect?');
  assert.equal(results.length, 1);
  const [result] = results;
  assert.equal(result.id, 'BICYCLE-SECURE-01');
  assert.doesNotMatch(result.fragment, /mechanical failure|manufacturing defect/i);
});

test('queries with no matching knowledge return no context', () => {
  assert.deepEqual(retrieve('What is the color of a comet?'), []);
});

test('invalid query and topK fail fast', () => {
  assert.throws(() => retrieve(' '), /non-empty string/);
  assert.throws(() => retrieve('bicycle', { topK: 0 }), /positive integer/);
});
