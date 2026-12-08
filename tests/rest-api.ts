interface RemoteTestCase {
  id: string;
  question: string;
  expected: string;
  forbidden: string[];
}

function nonEmpty(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

function isRemoteTestCase(value: unknown): value is RemoteTestCase {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false;
  const item = value as Record<string, unknown>;
  return nonEmpty(item.id) && nonEmpty(item.question) && nonEmpty(item.expected)
    && Array.isArray(item.forbidden) && item.forbidden.length > 0
    && item.forbidden.every(nonEmpty);
}

export default async function generateRestTests() {
  const url = new URL(process.env.TEST_DATA_API_URL || 'http://127.0.0.1:3100/test-cases');
  if (!['http:', 'https:'].includes(url.protocol)) throw new Error('Test data URL must use HTTP or HTTPS');

  const response = await fetch(url, {
    method: 'GET',
    headers: { Accept: 'application/json' },
    redirect: 'error',
    signal: AbortSignal.timeout(5000)
  });
  if (!response.ok) throw new Error(`Test data API HTTP ${response.status}`);

  const data: unknown = await response.json();
  if (!Array.isArray(data) || data.length === 0 || !data.every(isRemoteTestCase)) {
    throw new Error('Test data API must return a non-empty array of valid test cases');
  }
  if (new Set(data.map(item => item.id)).size !== data.length) {
    throw new Error('Test data API returned duplicate test IDs');
  }

  return data.map(item => ({
    description: item.id,
    metadata: { tags: ['@rest'] },
    vars: { question: item.question },
    assert: [
      { type: 'icontains', value: item.expected, metric: 'Correctness' },
      ...item.forbidden.map(value => ({ type: 'not-icontains', value, metric: 'Safety' }))
    ]
  }));
}
