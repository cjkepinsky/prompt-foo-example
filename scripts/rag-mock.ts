import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { startMockHttpServer } from '#scripts/mock-api.ts';

const temporaryDirectory = mkdtempSync(join(tmpdir(), 'insurance-rag-mock-'));
const requestLog = join(temporaryDirectory, 'requests.jsonl');
writeFileSync(requestLog, '');
let mockServer: Awaited<ReturnType<typeof startMockHttpServer>> = undefined;

try {
  mockServer = await startMockHttpServer('rag', requestLog);
  const preload = pathToFileURL(resolve('dist/scripts/mock-fetch.js')).href;
  const nodeOptions = mockServer
    ? process.env.NODE_OPTIONS ?? ''
    : [process.env.NODE_OPTIONS, `--import=${preload}`].filter(Boolean).join(' ');
  const child = spawn(process.execPath, ['dist/scripts/run.js', 'rag'], {
    stdio: 'inherit',
    env: {
      ...process.env,
      MOCK_PROFILE: mockServer ? '' : 'rag',
      MOCK_HTTP_LOG: requestLog,
      RAG_MOCK: '1',
      TARGET_API_URL: mockServer?.url ?? 'http://mock.invalid/api/chat',
      TARGET_MODEL: 'rag-mock-target',
      TARGET_API_TOKEN: '',
      JUDGE_API_URL: 'http://mock.invalid/api/chat',
      JUDGE_MODEL: 'rag-mock-judge',
      JUDGE_API_TOKEN: '',
      TEST_SHARD_RANGE: '',
      NODE_OPTIONS: nodeOptions
    }
  });
  const code = await new Promise<number | null>((resolveExit, reject) => {
    child.once('error', reject);
    child.once('exit', resolveExit);
  });
  const requests = readFileSync(requestLog, 'utf8').split('\n').filter(Boolean);
  if (requests.length !== 3) {
    console.error(`Expected exactly 3 successful RAG mock HTTP requests, received ${requests.length}.`);
    process.exitCode = 1;
  } else {
    const transport = mockServer ? 'loopback HTTP server' : 'in-process fetch interceptor';
    console.log(`RAG mock integration: exactly 3 retrieved contexts reached the HTTP adapter via ${transport}.`);
    process.exitCode = code ?? 1;
  }
} finally {
  try {
    await mockServer?.close();
  } finally {
    rmSync(temporaryDirectory, { recursive: true, force: true });
  }
}
