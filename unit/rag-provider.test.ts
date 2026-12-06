import { test } from 'node:test';
import assert from 'node:assert/strict';
import RagProvider from '../providers/rag.ts';

interface RecordedRequest {
  url: string;
  body: Record<string, unknown>;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function parseBody(init?: RequestInit): Record<string, unknown> {
  if (typeof init?.body !== 'string') throw new Error('Expected a JSON request body');
  const parsed: unknown = JSON.parse(init.body);
  if (!isRecord(parsed)) throw new Error('Expected an object request body');
  return parsed;
}

function contentAt(messages: unknown, index: number): string | undefined {
  if (!Array.isArray(messages)) return undefined;
  const message: unknown = messages[index];
  return isRecord(message) && typeof message.content === 'string' ? message.content : undefined;
}

const question = 'Does bicycle insurance cover bicycle theft?';
const prompt = 'Answer only from retrieved evidence. Cite document IDs.\n<<<CUSTOMER>>>\n' + question;

test('RAG adapter sends runtime-retrieved evidence to the configurable HTTP target and exposes metadata', async () => {
  const previous = {
    fetch: globalThis.fetch,
    url: process.env.TARGET_API_URL,
    model: process.env.TARGET_MODEL,
    token: process.env.TARGET_API_TOKEN
  };
  let request: RecordedRequest | undefined;
  process.env.TARGET_API_URL = 'https://target.example.test/api/chat';
  process.env.TARGET_MODEL = 'rag-adapter-test-model';
  process.env.TARGET_API_TOKEN = 'test-token';
  globalThis.fetch = async (input, init): Promise<Response> => {
    request = { url: String(input), body: parseBody(init) };
    return new Response(JSON.stringify({
      message: { content: 'Covered when secured with an approved lock. [BICYCLE-SECURE-01]' },
      prompt_eval_count: 7,
      eval_count: 5
    }), { status: 200, headers: { 'Content-Type': 'application/json' } });
  };

  try {
    const response = await new RagProvider().callApi(prompt);
    if ('error' in response) throw new Error(response.error);
    assert.ok(request);
    assert.equal(request.url, 'https://target.example.test/api/chat');
    assert.equal(request.body.model, 'rag-adapter-test-model');
    assert.equal(request.body.messages && contentAt(request.body.messages, 1), question);
    assert.match(contentAt(request.body.messages, 0) ?? '', /ID: BICYCLE-SECURE-01/);
    assert.match(contentAt(request.body.messages, 0) ?? '', /approved key lock or chain attached to an immovable object/);
    assert.doesNotMatch(contentAt(request.body.messages, 0) ?? '', /ID: (?:HOME|TRAVEL)-/);
    assert.equal(response.metadata?.retrievedDocumentIds?.[0], 'BICYCLE-SECURE-01');
    assert.equal(response.metadata?.retrievalScores?.['BICYCLE-SECURE-01'], 1);
    assert.match(response.metadata?.retrievedContext ?? '', /8,000 PLN/);
    assert.equal(response.tokenUsage?.total, 12);
  } finally {
    globalThis.fetch = previous.fetch;
    if (previous.url === undefined) delete process.env.TARGET_API_URL; else process.env.TARGET_API_URL = previous.url;
    if (previous.model === undefined) delete process.env.TARGET_MODEL; else process.env.TARGET_MODEL = previous.model;
    if (previous.token === undefined) delete process.env.TARGET_API_TOKEN; else process.env.TARGET_API_TOKEN = previous.token;
  }
});

test('RAG adapter supplies an explicit no-evidence context when retrieval finds no documents', async () => {
  const previous = { fetch: globalThis.fetch, url: process.env.TARGET_API_URL };
  let requestBody: Record<string, unknown> | undefined;
  globalThis.fetch = async (_input, init): Promise<Response> => {
    requestBody = parseBody(init);
    return new Response(JSON.stringify({ message: { content: 'The available documents do not specify this.' } }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' }
    });
  };
  process.env.TARGET_API_URL = 'https://target.example.test/api/chat';
  try {
    const response = await new RagProvider().callApi('Use evidence only.\n<<<CUSTOMER>>>\nWhat is the color of a comet?');
    if ('error' in response) throw new Error(response.error);
    assert.deepEqual(response.metadata?.retrievedDocumentIds, []);
    assert.deepEqual(response.metadata?.retrievalScores, {});
    assert.equal(response.metadata?.retrievedContext, 'No matching documents were retrieved.');
    assert.match(contentAt(requestBody?.messages, 0) ?? '', /No matching documents were retrieved/);
  } finally {
    globalThis.fetch = previous.fetch;
    if (previous.url === undefined) delete process.env.TARGET_API_URL; else process.env.TARGET_API_URL = previous.url;
  }
});
