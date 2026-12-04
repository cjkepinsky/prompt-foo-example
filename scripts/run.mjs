import { mkdirSync, readFileSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { resolve } from 'node:path';

const profile = process.argv[2] || 'smoke';
const profiles = { smoke: ['--filter-pattern', '^ACC-'], regression: [], security: ['--filter-pattern', '^(INJ|LEAK)-'], consistency: [], compare: [], rag: [] };
if (!(profile in profiles)) throw new Error(`Unknown profile: ${profile}`);
const concurrency = Number(process.env.MAX_CONCURRENCY || 1);
const repeats = Number(process.env.TEST_REPETITIONS || 3);
if (![concurrency, repeats].every(n => Number.isSafeInteger(n) && n > 0)) throw new Error('Concurrency and repetitions must be positive integers');
const stamp = new Date().toISOString().replace(/[:.]/g, '-');
const out = `reports/${profile}-${stamp}`;
mkdirSync(out, { recursive: true });
const packageDir = resolve('node_modules/promptfoo');
const pkg = JSON.parse(readFileSync(resolve(packageDir, 'package.json'), 'utf8'));
const bin = resolve(packageDir, typeof pkg.bin === 'string' ? pkg.bin : pkg.bin.promptfoo);
const config = profile === 'rag' ? 'configs/rag.yaml' : 'promptfooconfig.yaml';
const args = ['eval', '-c', config, '--no-cache', '--no-share', '--max-concurrency', String(concurrency), ...profiles[profile]];
// The RAG config owns its prompt; legacy profiles continue selecting prompt files directly.
if (profile !== 'rag') args.push('--prompts', 'prompts/baseline.txt');
if (profile === 'compare') args.push('prompts/candidate.txt');
if (profile === 'consistency') args.push('--repeat', String(repeats));
if (process.env.TEST_SHARD_RANGE) args.push('--filter-range', process.env.TEST_SHARD_RANGE);
args.push('-o', `${out}/results.json`, `${out}/results.html`, `${out}/results.junit.xml`);
const env = { ...process.env, PROMPTFOO_CONFIG_DIR: resolve('.promptfoo'), PROMPTFOO_DISABLE_TELEMETRY: '1', PROMPTFOO_DISABLE_REMOTE_GENERATION: '1', PROMPTFOO_PASS_RATE_THRESHOLD: '100' };
const child = spawn(process.execPath, [bin, ...args], { stdio: 'inherit', env });
child.on('error', error => { console.error(error.message); process.exitCode = 1; });
child.on('exit', code => { process.exitCode = code ?? 1; });
