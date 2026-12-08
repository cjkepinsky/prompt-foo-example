// Implements a deterministic Ollama-compatible mock that validates requests and RAG evidence without a live model.
import { appendFileSync, readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { once } from 'node:events';

export type MockProfile = 'smoke' | 'rag';

export interface MockHttpServer {
  url: string;
  close: () => Promise<void>;
}

interface MockRequest {
  model: string;
  stream: unknown;
  messages: unknown[];
}

interface RagFixture {
  id: string;
  required: string[];
  answer: string;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isStringRecord(value: unknown): value is Record<string, string> {
  return isRecord(value) && Object.values(value).every((item) => typeof item === 'string');
}

function readRequest(value: unknown): MockRequest | undefined {
  if (!isRecord(value) || typeof value.model !== 'string' || !Array.isArray(value.messages)) return undefined;
  return { model: value.model, stream: value.stream, messages: value.messages };
}

function messageContent(value: unknown): string | undefined {
  return isRecord(value) && typeof value.content === 'string' ? value.content : undefined;
}

const smokeResponsesJson: unknown = JSON.parse(
  readFileSync(new URL('../../datasets/mock-responses.json', import.meta.url), 'utf8')
);
if (!isStringRecord(smokeResponsesJson)) throw new Error('Mock response fixture must be a question-to-answer object');
const smokeResponses = new Map(Object.entries(smokeResponsesJson));

const ragFixtures = new Map<string, RagFixture>([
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

export function respondToMockRequest(
  profile: MockProfile,
  method: string | undefined,
  requestUrl: string,
  rawBody: string,
  requestLog: string
): Record<string, unknown> {
  if (method !== 'POST' || new URL(requestUrl, 'http://mock.invalid').pathname !== '/api/chat') {
    throw new Error('Mock API expected POST /api/chat');
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawBody);
  } catch {
    throw new Error('Mock API received invalid JSON');
  }

  const request = readRequest(parsed);
  const expectedModel = profile === 'rag' ? 'rag-mock-target' : 'mock-smoke-target';
  if (!request || request.model !== expectedModel || request.stream !== false) {
    throw new Error('Mock API received an unexpected model, stream option, or request body');
  }
  const question = messageContent(request.messages.at(-1));
  if (!question) throw new Error('Mock API request did not contain a user question');

  let answer: string | undefined;
  let documentIds: string[] = [];
  if (profile === 'smoke') {
    answer = smokeResponses.get(question);
    if (!answer) throw new Error(`No deterministic smoke response is defined for: ${question}`);
  } else {
    const fixture = ragFixtures.get(question);
    const system = messageContent(request.messages[0]) ?? '';
    if (!fixture) throw new Error(`No deterministic RAG response is defined for: ${question}`);
    if (!system.includes(`ID: ${fixture.id}`)
      || fixture.required.some((text) => !system.toLowerCase().includes(text.toLowerCase()))) {
      throw new Error(`Retrieved evidence for ${fixture.id} was not passed to the target model`);
    }
    if (question.includes('travel insurance') && /ID: (HOME|BICYCLE)-/.test(system)) {
      throw new Error('An unrelated policy was passed to the travel scenario');
    }
    answer = fixture.answer;
    documentIds = [...system.matchAll(/ID:\s*([A-Z0-9-]+)/g)].map((match) => match[1]);
  }

  appendFileSync(requestLog, `${JSON.stringify({ profile, model: request.model, question, documentIds })}\n`);
  return { message: { content: answer }, prompt_eval_count: 1, eval_count: 1 };
}

export async function startMockHttpServer(profile: MockProfile, requestLog: string): Promise<MockHttpServer | undefined> {
  const server = createServer(async (request, response) => {
    const chunks: Buffer[] = [];
    try {
      for await (const chunk of request) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
      const body = respondToMockRequest(
        profile,
        request.method,
        request.url ?? '/',
        Buffer.concat(chunks).toString('utf8'),
        requestLog
      );
      response.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify(body));
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Invalid mock request';
      response.writeHead(422, { 'Content-Type': 'text/plain' }).end(message);
    }
  });

  try {
    const listening = once(server, 'listening');
    server.listen(0, '127.0.0.1');
    await listening;
    const address = server.address();
    if (!address || typeof address === 'string') throw new Error('Mock HTTP server did not bind to a TCP port');
    return {
      url: `http://127.0.0.1:${address.port}/api/chat`,
      close: () => new Promise((resolveClose, reject) => {
        server.close((error) => error ? reject(error) : resolveClose());
      })
    };
  } catch (error) {
    try {
      server.close();
    } catch {
      // The server may not have reached the listening state.
    }
    if (isRecord(error) && (error.code === 'EPERM' || error.code === 'EACCES')) return undefined;
    throw error;
  }
}
