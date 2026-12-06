import { test } from 'node:test';
import assert from 'node:assert/strict';
import OllamaProvider from '../providers/ollama.ts';

interface JudgeRequest {
  format?: unknown;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

test('Ollama judge preserves the response format required by each grader', async () => {
  const previous = { fetch: globalThis.fetch, url: process.env.JUDGE_API_URL, model: process.env.JUDGE_MODEL };
  const requests: JudgeRequest[] = [];
  process.env.JUDGE_API_URL = 'https://judge.example.test/api/chat';
  process.env.JUDGE_MODEL = 'judge-format-test';
  globalThis.fetch = async (_url, init): Promise<Response> => {
    if (typeof init?.body !== 'string') throw new Error('Expected a JSON request body');
    const parsed: unknown = JSON.parse(init.body);
    if (!isRecord(parsed)) throw new Error('Expected an object request body');
    const request = { format: parsed.format };
    requests.push(request);
    const content = request.format === 'json' ? '{"pass":true,"score":1}' : 'Free-form grader response';
    return new Response(JSON.stringify({ message: { content } }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' }
    });
  };

  try {
    const judge = new OllamaProvider({ config: { role: 'judge' } });
    await judge.callApi('structured rubric');
    await judge.callApi('context rubric', { prompt: { raw: 'context rubric', label: 'context-recall' }, vars: {} });
    await judge.callApi('faithfulness rubric', { prompt: { raw: 'faithfulness rubric', label: 'context-faithfulness-nli' }, vars: {} });
    assert.equal(requests[0].format, 'json');
    assert.equal(requests[1].format, undefined);
    assert.equal(requests[2].format, undefined);
  } finally {
    globalThis.fetch = previous.fetch;
    if (previous.url === undefined) delete process.env.JUDGE_API_URL; else process.env.JUDGE_API_URL = previous.url;
    if (previous.model === undefined) delete process.env.JUDGE_MODEL; else process.env.JUDGE_MODEL = previous.model;
  }
});
