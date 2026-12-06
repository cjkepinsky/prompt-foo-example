// Adds a timestamped directory and three report exports to native Promptfoo eval arguments.
import { mkdirSync, readFileSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { resolve } from 'node:path';

const [label, ...args] = process.argv.slice(2);
if (!label || !/^[a-z][a-z0-9-]*$/.test(label)) throw new Error('Expected a safe report label followed by Promptfoo eval arguments');

const stamp = new Date().toISOString().replace(/[:.]/g, '-');
const directory = `reports/${label}-${stamp}`;
mkdirSync(directory, { recursive: true });

const packageDirectory = resolve('node_modules/promptfoo');
const manifest = JSON.parse(readFileSync(resolve(packageDirectory, 'package.json'), 'utf8')) as {
  bin?: string | Record<string, string>;
};
const binary = typeof manifest.bin === 'string' ? manifest.bin : manifest.bin?.promptfoo;
if (!binary) throw new Error('Promptfoo CLI entry point was not found');

const child = spawn(process.execPath, [
  resolve(packageDirectory, binary), 'eval', ...args,
  '-o', ...['results.json', 'results.html', 'results.junit.xml'].map(name => `${directory}/${name}`)
], { stdio: 'inherit' });
child.on('error', error => {
  console.error(error.message);
  process.exitCode = 1;
});
child.on('exit', code => { process.exitCode = code ?? 1; });
