// Adds timestamped report exports and a portable, private execution environment to native Promptfoo eval arguments.
import { mkdirSync, readFileSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { resolve } from 'node:path';

const [label, ...args] = process.argv.slice(2);
if (!label || !/^[a-z][a-z0-9-]*$/.test(label)) throw new Error('Expected a safe report label followed by Promptfoo eval arguments');

function positiveInteger(value: string, name: string): string {
  const number = Number(value);
  if (!Number.isSafeInteger(number) || number <= 0) throw new Error(`${name} must be a positive integer`);
  return String(number);
}

// Keep environment overrides; Promptfoo owns the defaults and native CLI parsing.
const environmentArgs: string[] = [];
if (process.env.MAX_CONCURRENCY) {
  environmentArgs.push('--max-concurrency', positiveInteger(process.env.MAX_CONCURRENCY, 'MAX_CONCURRENCY'));
}
if (process.env.TEST_SHARD_RANGE) environmentArgs.push('--filter-range', process.env.TEST_SHARD_RANGE);
const repeatIndex = args.indexOf('--repeat');
if (label === 'consistency' && repeatIndex >= 0 && process.env.TEST_REPETITIONS) {
  args[repeatIndex + 1] = positiveInteger(process.env.TEST_REPETITIONS, 'TEST_REPETITIONS');
}

const stamp = new Date().toISOString().replace(/[:.]/g, '-');
const outputDirectory = `reports/${label}-${stamp}`;
mkdirSync(outputDirectory, { recursive: true });

const packageDirectory = resolve('node_modules/promptfoo');
const manifest = JSON.parse(readFileSync(resolve(packageDirectory, 'package.json'), 'utf8')) as {
  bin?: string | Record<string, string>;
};
const binary = typeof manifest.bin === 'string' ? manifest.bin : manifest.bin?.promptfoo;
if (!binary) throw new Error('Promptfoo CLI entry point was not found');

const child = spawn(process.execPath, [
  resolve(packageDirectory, binary), 'eval', ...environmentArgs, ...args,
  '-o', `${outputDirectory}/results.json`, `${outputDirectory}/results.html`, `${outputDirectory}/results.junit.xml`
], {
  stdio: 'inherit',
  env: {
    ...process.env,
    ...(process.env.MOCK_EVAL_NODE_OPTIONS !== undefined ? { NODE_OPTIONS: process.env.MOCK_EVAL_NODE_OPTIONS } : {}),
    PROMPTFOO_CONFIG_DIR: resolve('.promptfoo'),
    PROMPTFOO_DISABLE_TELEMETRY: '1',
    PROMPTFOO_DISABLE_REMOTE_GENERATION: '1',
    PROMPTFOO_PASS_RATE_THRESHOLD: '100'
  }
});
child.on('error', error => {
  console.error(error.message);
  process.exitCode = 1;
});
child.on('exit', code => { process.exitCode = code ?? 1; });
