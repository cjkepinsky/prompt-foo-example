import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { once } from 'node:events';
import OllamaProvider from '../providers/ollama.mjs';

test('HTTP adapter: real prior response, fresh history, separate judge, HTTP errors', async () => {
  const requests = [];
  const server = createServer(async (req, res) => {
    const chunks = []; for await (const chunk of req) chunks.push(chunk);
    const data = JSON.parse(Buffer.concat(chunks).toString()); requests.push(data);
    if (data.messages.at(-1).content === 'error') { res.writeHead(503).end(); return; }
    res.writeHead(200, {'Content-Type':'application/json'}).end(JSON.stringify({ message: { content: data.format === 'json' ? '{"pass":true,"score":1,"reason":"mock"}' : 'reply' }, prompt_eval_count: 2, eval_count: 1 }));
  });
  server.listen(0, '127.0.0.1'); await once(server, 'listening');
  const url = `http://127.0.0.1:${server.address().port}/api/chat`;
  process.env.TARGET_API_URL = url; process.env.JUDGE_API_URL = url;
  try {
    const provider = new OllamaProvider();
    const result = await provider.callApi('Rules <<<CUSTOMER>>> final', { vars: { historyQuestions: '["first"]', expectedAmount: 999 } });
    assert.equal(result.output, 'reply'); assert.equal(result.tokenUsage.total, 6);
    assert.equal(requests[1].messages[2].content, 'reply');
    assert.equal(JSON.stringify(requests).includes('999'), false);
    await provider.callApi('Rules <<<CUSTOMER>>> new'); assert.equal(requests[2].messages.length, 2);
    const judge = new OllamaProvider({ config: { role: 'judge' } });
    const graded = await judge.callApi('[{"role":"user","content":"grade"}]');
    assert.equal(JSON.parse(graded.output).pass, true); assert.equal(requests[3].format, 'json');
    await judge.callApi('context recall rubric', { prompt: { label: 'context-recall' } });
    assert.equal(requests[4].format, undefined);
    await judge.callApi('faithfulness rubric', { prompt: { label: 'context-faithfulness-nli' } });
    assert.equal(requests[5].format, undefined);
    assert.equal((await provider.callApi('Rules <<<CUSTOMER>>> error')).error, 'Ollama HTTP 503');
  } finally { server.close(); delete process.env.TARGET_API_URL; delete process.env.JUDGE_API_URL; }
});
