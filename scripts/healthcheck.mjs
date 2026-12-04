import { chat, settings } from '../providers/ollama.mjs';
for (const role of ['target', 'judge']) {
  const cfg = settings(role);
  await chat(cfg, [{ role: 'user', content: 'Reply with a short JSON object containing an ok field.' }], role === 'judge');
  console.log(`${role}: reachable (${cfg.model})`);
}
