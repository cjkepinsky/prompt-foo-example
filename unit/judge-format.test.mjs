import { test } from 'node:test';
import assert from 'node:assert/strict';
import OllamaProvider from '../providers/ollama.mjs';

test('Ollama judge preserves the response format required by each grader', async () => {
  const previous = { fetch: globalThis.fetch, url: process.env.JUDGE_API_URL, model: process.env.JUDGE_MODEL };
  const requests = [];
  process.env.JUDGE_API_URL = 'https://judge.example.test/api/chat';
  process.env.JUDGE_MODEL = 'judge-format-test';
  globalThis.fetch = async (_url, options) => {
    requests.push(JSON.parse(options.body));
    return { ok: true, json: async () => ({ message: { content: requests.at(-1).format === 'json' ? '{"pass":true,"score":1}' : 'Free-form grader response' } }) };
  };
  try {
    const judge = new OllamaProvider({ config: { role: 'judge' } });
    await judge.callApi('structured rubric');
    await judge.callApi('context rubric', { prompt: { label: 'context-recall' } });
    await judge.callApi('faithfulness rubric', { prompt: { label: 'context-faithfulness-nli' } });
    assert.equal(requests[0].format, 'json');
    assert.equal(requests[1].format, undefined);
    assert.equal(requests[2].format, undefined);
  } finally {
    globalThis.fetch = previous.fetch;
    if (previous.url === undefined) delete process.env.JUDGE_API_URL; else process.env.JUDGE_API_URL = previous.url;
    if (previous.model === undefined) delete process.env.JUDGE_MODEL; else process.env.JUDGE_MODEL = previous.model;
  }
});
