// Provides an offline fetch interceptor for smoke and RAG when the environment forbids binding a loopback HTTP server.
import { respondToMockRequest, type MockProfile } from './mock-api.ts';

const profileValue = process.env.MOCK_PROFILE;
const requestLog = process.env.MOCK_HTTP_LOG;
const endpoint = process.env.TARGET_API_URL;

if (profileValue === 'smoke' || profileValue === 'rag') {
  const profile: MockProfile = profileValue;
  if (!requestLog || !endpoint) throw new Error('Mock profile requires MOCK_HTTP_LOG and TARGET_API_URL');
  const expectedEndpoint = new URL(endpoint).href;

  globalThis.fetch = async (input, init): Promise<Response> => {
    const url = input instanceof Request ? input.url : input instanceof URL ? input.href : String(input);
    if (url !== expectedEndpoint) throw new Error(`Unexpected outbound request in offline mock profile: ${url}`);
    const method = init?.method ?? (input instanceof Request ? input.method : 'GET');
    const rawBody = init?.body ?? (input instanceof Request ? await input.clone().text() : undefined);
    if (typeof rawBody !== 'string') throw new Error('Mock API expected a JSON request body');

    try {
      const body = respondToMockRequest(profile, method, url, rawBody, requestLog);
      return new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Mock API rejected the request';
      throw new Error(`Mock API rejected request: ${message}`);
    }
  };
}
