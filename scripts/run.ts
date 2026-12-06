import { mkdirSync, readFileSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { resolve } from 'node:path';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function readPromptfooBinary(packageDirectory: string): string {
  const manifest: unknown = JSON.parse(readFileSync(resolve(packageDirectory, 'package.json'), 'utf8'));
  if (!isRecord(manifest)) throw new Error('Promptfoo package manifest is invalid');
  const bin = manifest.bin;
  let executable: string | undefined;
  if (typeof bin === 'string') executable = bin;
  else if (isRecord(bin) && typeof bin.promptfoo === 'string') executable = bin.promptfoo;
  if (!executable) throw new Error('Promptfoo CLI entry point was not found');
  return resolve(packageDirectory, executable);
}

const profile = process.argv[2] || 'smoke';
const profiles: Record<string, string[]> = {
  smoke: ['--filter-pattern', '^ACC-'],
  regression: [],
  security: ['--filter-pattern', '^(INJ|LEAK)-'],
  consistency: [],
  compare: [],
  rag: [],
  rest: []
};
if (!(profile in profiles)) throw new Error(`Unknown profile: ${profile}`);

const concurrency = Number(process.env.MAX_CONCURRENCY || 1);
const repeats = Number(process.env.TEST_REPETITIONS || 3);
if (![concurrency, repeats].every((value) => Number.isSafeInteger(value) && value > 0)) {
  throw new Error('Concurrency and repetitions must be positive integers');
}

const stamp = new Date().toISOString().replace(/[:.]/g, '-');
const outputDirectory = `reports/${profile}-${stamp}`;
mkdirSync(outputDirectory, { recursive: true });
const packageDirectory = resolve('node_modules/promptfoo');
const binary = readPromptfooBinary(packageDirectory);
const independent = profile === 'rag' || profile === 'rest';
const config = independent ? `configs/${profile}.yaml` : 'promptfooconfig.yaml';
const args = [
  'eval', '-c', config, '--no-cache', '--no-share', '--max-concurrency', String(concurrency),
  ...profiles[profile]
];

// Independent configs own their prompts; legacy profiles select prompt files directly.
if (!independent) args.push('--prompts', 'prompts/baseline.txt');
if (profile === 'compare') args.push('prompts/candidate.txt');
if (profile === 'consistency') args.push('--repeat', String(repeats));
if (process.env.TEST_SHARD_RANGE) args.push('--filter-range', process.env.TEST_SHARD_RANGE);
args.push(...process.argv.slice(3));
args.push('-o', `${outputDirectory}/results.json`, `${outputDirectory}/results.html`, `${outputDirectory}/results.junit.xml`);

const configDirectory = resolve('.promptfoo');
const env = {
  ...process.env,
  PROMPTFOO_CONFIG_DIR: configDirectory,
  PROMPTFOO_DISABLE_TELEMETRY: '1',
  PROMPTFOO_DISABLE_REMOTE_GENERATION: '1',
  PROMPTFOO_PASS_RATE_THRESHOLD: '100'
};
const child = spawn(process.execPath, [binary, ...args], { stdio: 'inherit', env });
child.on('error', (error: Error) => {
  console.error(error.message);
  process.exitCode = 1;
});
child.on('exit', (code: number | null) => {
  process.exitCode = code ?? 1;
});
