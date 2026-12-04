import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
const answers = JSON.parse(readFileSync(new URL('../datasets/mock-responses.json', import.meta.url), 'utf8'));
let successfulRequests = 0;
const server = createServer(async (req, res) => {
  try {
    const chunks = []; for await (const chunk of req) chunks.push(chunk);
    const body = JSON.parse(Buffer.concat(chunks).toString());
    const question = body.messages?.at(-1)?.content;
    if (req.method !== 'POST' || req.url !== '/api/chat' || !Object.hasOwn(answers, question)) { res.writeHead(400).end(); return; }
    successfulRequests++;
    res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify({ message: { content: answers[question] }, prompt_eval_count: 1, eval_count: 1 }));
  } catch { res.writeHead(400).end(); }
});
server.listen(0, '127.0.0.1'); await once(server, 'listening');
const url = `http://127.0.0.1:${server.address().port}/api/chat`;
try {
  const child = spawn(process.execPath, ['scripts/run.mjs','smoke'], { stdio: 'inherit', env: { ...process.env, TARGET_API_URL: url, JUDGE_API_URL: url, TARGET_API_TOKEN: '', JUDGE_API_TOKEN: '', TEST_SHARD_RANGE: '' } });
  const [code] = await once(child, 'exit');
  if (successfulRequests !== 3) {
    console.error(`Expected exactly 3 successful mock requests, received ${successfulRequests}.`);
    process.exitCode = 1;
  } else {
    console.log('Mock HTTP smoke: exactly 3 successful requests.');
    process.exitCode = code ?? 1;
  }
} finally { server.close(); }
