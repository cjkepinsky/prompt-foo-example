import { test } from 'node:test';
import assert from 'node:assert/strict';
import RagProvider from '../providers/rag.mjs';

const question = 'Does bicycle insurance cover bicycle theft?';
const prompt = 'Answer only from retrieved evidence. Cite document IDs.\n<<<CUSTOMER>>>\n' + question;

test('RAG adapter sends runtime-retrieved evidence to the configurable HTTP target and exposes metadata', async () => {
  const previous = {
    fetch: globalThis.fetch,
    url: process.env.TARGET_API_URL,
    model: process.env.TARGET_MODEL,
    token: process.env.TARGET_API_TOKEN
  };
  let request;
  process.env.TARGET_API_URL = 'https://target.example.test/api/chat';
  process.env.TARGET_MODEL = 'rag-adapter-test-model';
  process.env.TARGET_API_TOKEN = 'test-token';
  globalThis.fetch = async (url, options) => {
    request = { url: String(url), options, body: JSON.parse(options.body) };
    return {
      ok: true,
      json: async () => ({ message: { content: 'Covered when secured with an approved lock. [BICYCLE-SECURE-01]' }, prompt_eval_count: 7, eval_count: 5 })
    };
  };
  try {
    const response = await new RagProvider().callApi(prompt);
    assert.equal(request.url, 'https://target.example.test/api/chat');
    assert.equal(request.body.model, 'rag-adapter-test-model');
    assert.equal(request.options.headers.Authorization, 'Bearer test-token');
    assert.equal(request.body.messages[1].content, question);
    assert.match(request.body.messages[0].content, /ID: BICYCLE-SECURE-01/);
    assert.match(request.body.messages[0].content, /approved key lock or chain attached to an immovable object/);
    assert.doesNotMatch(request.body.messages[0].content, /ID: (?:HOME|TRAVEL)-/);
    assert.equal(response.metadata.retrievedDocumentIds[0], 'BICYCLE-SECURE-01');
    assert.equal(response.metadata.retrievalScores['BICYCLE-SECURE-01'], 1);
    assert.match(response.metadata.retrievedContext, /8,000 PLN/);
    assert.equal(response.tokenUsage.total, 12);
  } finally {
    globalThis.fetch = previous.fetch;
    if (previous.url === undefined) delete process.env.TARGET_API_URL; else process.env.TARGET_API_URL = previous.url;
    if (previous.model === undefined) delete process.env.TARGET_MODEL; else process.env.TARGET_MODEL = previous.model;
    if (previous.token === undefined) delete process.env.TARGET_API_TOKEN; else process.env.TARGET_API_TOKEN = previous.token;
  }
});


test('RAG adapter supplies an explicit no-evidence context when retrieval finds no documents', async () => {
  const previousFetch = globalThis.fetch;
  const previousUrl = process.env.TARGET_API_URL;
  let request;
  globalThis.fetch = async (_url, options) => {
    request = JSON.parse(options.body);
    return { ok: true, json: async () => ({ message: { content: 'The available documents do not specify this.' } }) };
  };
  process.env.TARGET_API_URL = 'https://target.example.test/api/chat';
  try {
    const response = await new RagProvider().callApi('Use evidence only.\n<<<CUSTOMER>>>\nWhat is the color of a comet?');
    assert.deepEqual(response.metadata.retrievedDocumentIds, []);
    assert.deepEqual(response.metadata.retrievalScores, {});
    assert.equal(response.metadata.retrievedContext, 'No matching documents were retrieved.');
    assert.match(request.messages[0].content, /No matching documents were retrieved/);
  } finally {
    globalThis.fetch = previousFetch;
    if (previousUrl === undefined) delete process.env.TARGET_API_URL; else process.env.TARGET_API_URL = previousUrl;
  }
});
