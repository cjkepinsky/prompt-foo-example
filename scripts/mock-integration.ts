// Runs smoke, RAG or REST integration against controlled mocks, verifies actual request counts and cleans up resources.
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { startMockHttpServer } from './mock-api.ts';
import { startTestDataApi } from './test-data-api.ts';

const profile = process.argv[2];
if (profile !== 'smoke' && profile !== 'rag' && profile !== 'rest') throw new Error('Expected smoke, rag or rest');
const targetProfile = profile === 'rag' ? 'rag' : 'smoke';
const directory = mkdtempSync(join(tmpdir(), `insurance-${profile}-mock-`));
const requestLog = join(directory, 'requests.jsonl');
writeFileSync(requestLog, '');

let target: Awaited<ReturnType<typeof startMockHttpServer>> = undefined;
let dataApi: Awaited<ReturnType<typeof startTestDataApi>> | undefined;
try {
  if (profile === 'rest') dataApi = await startTestDataApi(0);
  target = await startMockHttpServer(targetProfile, requestLog);
  if (profile === 'rest' && !target) throw new Error('REST integration requires real loopback HTTP');

  const preload = pathToFileURL(resolve('dist/scripts/mock-fetch.js')).href;
  const nodeOptions = target
    ? process.env.NODE_OPTIONS ?? ''
    : [process.env.NODE_OPTIONS, `--import=${preload}`].filter(Boolean).join(' ');
  // Reuse public npm profiles; skip their pre-build hooks because the mock command already compiled the project.
  const npm = process.env.npm_execpath;
  if (!npm) throw new Error('Start this integration through its npm script');
  const child = spawn(process.execPath, [npm, '--ignore-scripts', 'run', `test:${profile}`], {
    stdio: 'inherit',
    env: {
      ...process.env,
      MOCK_PROFILE: target ? '' : targetProfile,
      MOCK_HTTP_LOG: requestLog,
      RAG_MOCK: profile === 'rag' ? '1' : '',
      TARGET_API_URL: target?.url ?? 'http://mock.invalid/api/chat',
      TARGET_MODEL: profile === 'rag' ? 'rag-mock-target' : 'mock-smoke-target',
      TARGET_API_TOKEN: '',
      JUDGE_API_URL: 'http://mock.invalid/api/chat',
      JUDGE_MODEL: 'mock-judge',
      JUDGE_API_TOKEN: '',
      TEST_DATA_API_URL: dataApi?.url ?? '',
      TEST_SHARD_RANGE: '',
      MOCK_EVAL_NODE_OPTIONS: nodeOptions
    }
  });
  const code = await new Promise<number | null>((done, reject) => {
    child.once('error', reject);
    child.once('exit', done);
  });
  const requests = readFileSync(requestLog, 'utf8').split('\n').filter(Boolean);
  if (requests.length !== 3 || (dataApi && dataApi.requests < 1)) {
    throw new Error(`Expected exactly 3 target requests and, for REST, at least one test-data GET; got ${requests.length} target requests and ${dataApi?.requests ?? 0} GET requests`);
  }
  const transport = target ? 'loopback HTTP server' : 'in-process fetch interceptor';
  console.log(`${profile.toUpperCase()} mock integration: exactly 3 successful target requests via ${transport}.`);
  if (dataApi) console.log(`REST integration: ${dataApi.requests} test-data GET request(s).`);
  process.exitCode = code ?? 1;
} finally {
  try {
    await Promise.all([dataApi?.close(), target?.close()]);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
}
