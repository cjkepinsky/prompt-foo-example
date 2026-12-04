import { chat, settings } from '../providers/ollama.mjs';

for (const role of ['target', 'judge']) {
  try {
    const cfg = settings(role);
    await chat(cfg, [{ role: 'user', content: 'Reply with a short JSON object containing an ok field.' }], role === 'judge');
    console.log(`${role}: reachable (${cfg.model})`);
  } catch (error) {
    const code = error?.cause?.code;
    console.error(`${role}: health check failed (${code || error.message}).`);
    if (code === 'ECONNREFUSED') {
      console.error('Start Ollama or check the configured API URL in .env.');
    }
    console.error('Verify the server address, model availability and optional authentication.');
    process.exitCode = 1;
    break;
  }
}
