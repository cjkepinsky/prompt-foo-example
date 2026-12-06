import { readFileSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { resolve } from 'node:path';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

const configDirectory = resolve('.promptfoo');
const packageDirectory = resolve('node_modules/promptfoo');
const manifest: unknown = JSON.parse(readFileSync(resolve(packageDirectory, 'package.json'), 'utf8'));
if (!isRecord(manifest)) throw new Error('Promptfoo package manifest is invalid');
const bin = manifest.bin;
const executable = typeof bin === 'string'
  ? bin
  : isRecord(bin) && typeof bin.promptfoo === 'string'
    ? bin.promptfoo
    : undefined;
if (!executable) throw new Error('Promptfoo CLI entry point was not found');

const child = spawn(process.execPath, [resolve(packageDirectory, executable), 'view', configDirectory], {
  stdio: 'inherit',
  env: { ...process.env, PROMPTFOO_CONFIG_DIR: configDirectory }
});
child.on('error', (error: Error) => {
  console.error(error.message);
  process.exitCode = 1;
});
child.on('exit', (code: number | null) => {
  process.exitCode = code ?? 1;
});
