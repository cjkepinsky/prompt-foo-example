import { test } from 'node:test';
import assert from 'node:assert/strict';
import OllamaProvider from '../providers/ollama.js';

interface RecordedRequest {
  format?: unknown;
  messages?: unknown;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function messageContent(request: RecordedRequest, index: number): string | undefined {
  if (!Array.isArray(request.messages)) return undefined;
  const message: unknown = request.messages[index];
  return isRecord(message) && typeof message.content === 'string' ? message.content : undefined;
}

test('HTTP adapter: real prior response, fresh history, separate judge, HTTP errors', async () => {
  const previous = {
    fetch: globalThis.fetch,
    targetUrl: process.env.TARGET_API_URL,
    judgeUrl: process.env.JUDGE_API_URL
  };
  const requests: RecordedRequest[] = [];
  process.env.TARGET_API_URL = 'https://target.example.test/api/chat';
  process.env.JUDGE_API_URL = 'https://judge.example.test/api/chat';
  globalThis.fetch = async (_url, init): Promise<Response> => {
    if (typeof init?.body !== 'string') throw new Error('Expected a JSON request body');
    const parsed: unknown = JSON.parse(init.body);
    if (!isRecord(parsed)) throw new Error('Expected an object request body');
    const request: RecordedRequest = { format: parsed.format, messages: parsed.messages };
    requests.push(request);
    if (messageContent(request, Array.isArray(request.messages) ? request.messages.length - 1 : -1) === 'error') {
      return new Response('', { status: 503 });
    }
    const content = request.format === 'json' ? '{"pass":true,"score":1,"reason":"mock"}' : 'reply';
    return new Response(JSON.stringify({ message: { content }, prompt_eval_count: 2, eval_count: 1 }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' }
    });
  };

  try {
    const provider = new OllamaProvider();
    const result = await provider.callApi('Rules <<<CUSTOMER>>> final', {
      vars: { historyQuestions: '["first"]', expectedAmount: 999 },
      prompt: { raw: 'Rules <<<CUSTOMER>>> final', label: 'test' }
    });
    if ('error' in result) throw new Error(result.error);
    assert.equal(result.output, 'reply');
    assert.equal(result.tokenUsage?.total, 6);
    assert.equal(messageContent(requests[1], 2), 'reply');
    assert.equal(JSON.stringify(requests).includes('999'), false);

    await provider.callApi('Rules <<<CUSTOMER>>> new');
    assert.equal(Array.isArray(requests[2].messages) ? requests[2].messages.length : 0, 2);

    const judge = new OllamaProvider({ config: { role: 'judge' } });
    const graded = await judge.callApi('[{"role":"user","content":"grade"}]');
    if ('error' in graded) throw new Error(graded.error);
    const gradedBody: unknown = JSON.parse(graded.output);
    assert.ok(isRecord(gradedBody));
    assert.equal(gradedBody.pass, true);
    assert.equal(requests[3].format, 'json');

    await judge.callApi('context recall rubric', { prompt: { raw: 'context recall rubric', label: 'context-recall' }, vars: {} });
    assert.equal(requests[4].format, undefined);
    await judge.callApi('faithfulness rubric', { prompt: { raw: 'faithfulness rubric', label: 'context-faithfulness-nli' }, vars: {} });
    assert.equal(requests[5].format, undefined);
    const failure = await provider.callApi('Rules <<<CUSTOMER>>> error');
    assert.equal('error' in failure ? failure.error : undefined, 'Ollama HTTP 503');
  } finally {
    globalThis.fetch = previous.fetch;
    if (previous.targetUrl === undefined) delete process.env.TARGET_API_URL; else process.env.TARGET_API_URL = previous.targetUrl;
    if (previous.judgeUrl === undefined) delete process.env.JUDGE_API_URL; else process.env.JUDGE_API_URL = previous.judgeUrl;
  }
});
