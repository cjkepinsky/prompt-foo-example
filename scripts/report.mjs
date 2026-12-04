import { readFileSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { resolve } from 'node:path';

const configDir = resolve('.promptfoo');
const packageDir = resolve('node_modules/promptfoo');
const pkg = JSON.parse(readFileSync(resolve(packageDir, 'package.json'), 'utf8'));
const bin = resolve(packageDir, typeof pkg.bin === 'string' ? pkg.bin : pkg.bin.promptfoo);
const child = spawn(process.execPath, [bin, 'view', configDir], {
  stdio: 'inherit',
  env: { ...process.env, PROMPTFOO_CONFIG_DIR: configDir }
});

child.on('error', error => { console.error(error.message); process.exitCode = 1; });
child.on('exit', code => { process.exitCode = code ?? 1; });
