// Checks the configured target and judge through the real HTTP adapter to diagnose connectivity, model and authentication problems before evaluation.
import { chat, settings } from '../providers/ollama.ts';

for (const role of ['target', 'judge'] as const) {
  try {
    const config = settings(role);
    await chat(config, [{ role: 'user', content: 'Reply with a short JSON object containing an ok field.' }], role === 'judge');
    console.log(`${role}: reachable (${config.model})`);
  } catch (error) {
    const cause = error instanceof Error ? error.cause : undefined;
    const code = typeof cause === 'object' && cause !== null && 'code' in cause && typeof cause.code === 'string'
      ? cause.code
      : undefined;
    const message = error instanceof Error ? error.message : 'unknown error';
    console.error(`${role}: health check failed (${code || message}).`);
    if (code === 'ECONNREFUSED') console.error('Start Ollama or check the configured API URL in .env.');
    console.error('Verify the server address, model availability and optional authentication.');
    process.exitCode = 1;
    break;
  }
}
