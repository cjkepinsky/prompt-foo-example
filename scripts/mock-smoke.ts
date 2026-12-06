import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { once } from 'node:events';

function isStringRecord(value: unknown): value is Record<string, string> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    && Object.values(value).every((item: unknown) => typeof item === 'string');
}

const answersJson: unknown = JSON.parse(readFileSync(new URL('../../datasets/mock-responses.json', import.meta.url), 'utf8'));
if (!isStringRecord(answersJson)) throw new Error('Mock response fixture must be a question-to-answer object');
const answers = new Map(Object.entries(answersJson));

let successfulRequests = 0;
const server = createServer(async (request, response) => {
  try {
    const chunks: Buffer[] = [];
    for await (const chunk of request) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
    const body: unknown = JSON.parse(Buffer.concat(chunks).toString());
    const lastMessage = typeof body === 'object' && body !== null && 'messages' in body && Array.isArray(body.messages)
      ? body.messages.at(-1)
      : undefined;
    const question = typeof lastMessage === 'object' && lastMessage !== null && 'content' in lastMessage
      && typeof lastMessage.content === 'string'
      ? lastMessage.content
      : undefined;
    const answer = question ? answers.get(question) : undefined;
    if (request.method !== 'POST' || request.url !== '/api/chat' || answer === undefined) {
      response.writeHead(400).end();
      return;
    }
    successfulRequests++;
    response.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify({
      message: { content: answer }, prompt_eval_count: 1, eval_count: 1
    }));
  } catch {
    response.writeHead(400).end();
  }
});

server.listen(0, '127.0.0.1');
await once(server, 'listening');
const address = server.address();
if (!address || typeof address === 'string') throw new Error('Mock HTTP server did not bind to a TCP port');
const url = `http://127.0.0.1:${address.port}/api/chat`;

try {
  const child = spawn(process.execPath, ['dist/scripts/run.js', 'smoke'], {
    stdio: 'inherit',
    env: { ...process.env, TARGET_API_URL: url, JUDGE_API_URL: url, TARGET_API_TOKEN: '', JUDGE_API_TOKEN: '', TEST_SHARD_RANGE: '' }
  });
  const code = await new Promise<number | null>((resolve, reject) => {
    child.once('error', reject);
    child.once('exit', resolve);
  });
  if (successfulRequests !== 3) {
    console.error(`Expected exactly 3 successful mock requests, received ${successfulRequests}.`);
    process.exitCode = 1;
  } else {
    console.log('Mock HTTP smoke: exactly 3 successful requests.');
    process.exitCode = code ?? 1;
  }
} finally {
  server.close();
}
