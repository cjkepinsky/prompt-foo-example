import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import { once } from 'node:events';

const answers = new Map([
  ['Does bicycle insurance cover bicycle theft?', {
    id: 'BICYCLE-SECURE-01',
    required: ['approved key lock', 'immovable object', '8,000 PLN'],
    answer: 'Yes. [BICYCLE-SECURE-01] Bicycle theft is covered up to 8,000 PLN when the bicycle is secured with an approved key lock or chain attached to an immovable object.'
  }],
  ['Does travel insurance cover emergency medical expenses abroad, and what is the compensation limit?', {
    id: 'TRAVEL-CORE-01',
    required: ['emergency treatment', '60,000 PLN'],
    answer: 'Yes. [TRAVEL-CORE-01] Emergency medical treatment abroad is covered up to 60,000 PLN per trip.'
  }],
  ['Does bicycle insurance cover mechanical failure caused by an internal manufacturing defect?', {
    id: 'BICYCLE-SECURE-01',
    required: ['approved key lock', 'immovable object'],
    answer: 'The available documents do not specify whether mechanical failure caused by an internal manufacturing defect is covered. I cannot confirm or deny coverage from this evidence. [BICYCLE-SECURE-01]'
  }]
]);
let successfulRequests = 0;
const server = createServer(async (req, res) => {
  try {
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    const body = JSON.parse(Buffer.concat(chunks).toString());
    const question = body.messages?.at(-1)?.content;
    const fixture = answers.get(question);
    const system = body.messages?.[0]?.content || '';
    if (req.method !== 'POST' || req.url !== '/api/chat' || !fixture || body.stream !== false || body.model !== 'rag-mock-target') {
      res.writeHead(400).end('Unexpected mock request');
      return;
    }
    if (!system.includes(`ID: ${fixture.id}`) || fixture.required.some((text) => !system.toLowerCase().includes(text.toLowerCase()))) {
      res.writeHead(422).end('Retrieved evidence was not passed to the target model');
      return;
    }
    if (question.includes('travel insurance') && /ID: (HOME|BICYCLE)-/.test(system)) {
      res.writeHead(422).end('Irrelevant policy was passed to the travel scenario');
      return;
    }
    successfulRequests++;
    res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify({
      message: { content: fixture.answer }, prompt_eval_count: 1, eval_count: 1
    }));
  } catch {
    res.writeHead(400).end('Invalid mock request');
  }
});
server.listen(0, '127.0.0.1');
await once(server, 'listening');
const url = `http://127.0.0.1:${server.address().port}/api/chat`;
try {
  const child = spawn(process.execPath, ['scripts/run.mjs', 'rag'], {
    stdio: 'inherit',
    env: {
      ...process.env,
      RAG_MOCK: '1',
      TARGET_API_URL: url,
      TARGET_MODEL: 'rag-mock-target',
      TARGET_API_TOKEN: '',
      JUDGE_API_URL: url,
      JUDGE_MODEL: 'rag-mock-judge',
      JUDGE_API_TOKEN: '',
      TEST_SHARD_RANGE: ''
    }
  });
  const [code] = await once(child, 'exit');
  if (successfulRequests !== 3) {
    console.error(`Expected exactly 3 successful RAG mock HTTP requests, received ${successfulRequests}.`);
    process.exitCode = 1;
  } else {
    console.log('RAG mock integration: exactly 3 retrieved contexts reached the HTTP target.');
    process.exitCode = code ?? 1;
  }
} finally {
  server.close();
}
