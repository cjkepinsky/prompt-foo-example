import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const temporaryDirectory = mkdtempSync(join(tmpdir(), 'insurance-mock-smoke-'));
const requestLog = join(temporaryDirectory, 'requests.jsonl');
writeFileSync(requestLog, '');

try {
  const preload = pathToFileURL(resolve('dist/scripts/mock-fetch.js')).href;
  const nodeOptions = [process.env.NODE_OPTIONS, `--import=${preload}`].filter(Boolean).join(' ');
  const child = spawn(process.execPath, ['dist/scripts/run.js', 'smoke'], {
    stdio: 'inherit',
    env: {
      ...process.env,
      MOCK_PROFILE: 'smoke',
      MOCK_HTTP_LOG: requestLog,
      TARGET_API_URL: 'http://mock.invalid/api/chat',
      TARGET_MODEL: 'mock-smoke-target',
      TARGET_API_TOKEN: '',
      JUDGE_API_URL: 'http://mock.invalid/api/chat',
      JUDGE_MODEL: 'mock-smoke-judge',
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
    console.error(`Expected exactly 3 successful mock HTTP requests, received ${requests.length}.`);
    process.exitCode = 1;
  } else {
    console.log('Mock HTTP smoke: exactly 3 successful Ollama API requests.');
    process.exitCode = code ?? 1;
  }
} finally {
  rmSync(temporaryDirectory, { recursive: true, force: true });
}
