import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { startMockHttpServer } from './mock-api.ts';
import { startTestDataApi } from './test-data-api.ts';

const directory = mkdtempSync(join(tmpdir(), 'insurance-rest-mock-'));
const requestLog = join(directory, 'requests.jsonl');
writeFileSync(requestLog, '');
let dataApi: Awaited<ReturnType<typeof startTestDataApi>> | undefined;
let target: Awaited<ReturnType<typeof startMockHttpServer>> = undefined;

try {
  dataApi = await startTestDataApi(0);
  target = await startMockHttpServer('smoke', requestLog);
  if (!target) throw new Error('REST integration requires real loopback HTTP');

  const child = spawn(process.execPath, ['dist/scripts/run.js', 'rest'], {
    stdio: 'inherit',
    env: {
      ...process.env,
      TEST_DATA_API_URL: dataApi.url,
      TARGET_API_URL: target.url,
      TARGET_MODEL: 'mock-smoke-target',
      TARGET_API_TOKEN: '',
      TEST_SHARD_RANGE: ''
    }
  });
  const code = await new Promise<number | null>((done, reject) => {
    child.once('error', reject);
    child.once('exit', done);
  });
  const requests = readFileSync(requestLog, 'utf8').split('\n').filter(Boolean);
  if (dataApi.requests < 1 || requests.length !== 3) {
    throw new Error(`Expected at least one test-data GET and exactly 3 target requests; received ${dataApi.requests} and ${requests.length}`);
  }
  console.log(`REST integration: ${dataApi.requests} test-data GET request(s), 3 successful target HTTP requests.`);
  process.exitCode = code ?? 1;
} finally {
  try {
    await Promise.all([dataApi?.close(), target?.close()]);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
}
