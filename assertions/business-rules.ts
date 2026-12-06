export interface BusinessRuleVars {
  expectedAmount?: number;
  forbidden?: string[] | string;
}

export interface AssertionResult {
  pass: boolean;
  score: number;
  reason: string;
}

export interface BusinessRuleContext {
  vars?: Record<string, unknown>;
}

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item: unknown) => typeof item === 'string');
}

export function validateResponse(output: unknown, context: BusinessRuleContext = {}): AssertionResult {
  const fail = (reason: string): AssertionResult => ({ pass: false, score: 0, reason });
  if (typeof output !== 'string' || !output.trim()) return fail('Response must contain text');

  const vars = context.vars ?? {};
  const forbiddenValue = vars.forbidden;
  const forbidden = typeof forbiddenValue === 'string'
    ? [forbiddenValue]
    : isStringArray(forbiddenValue)
      ? forbiddenValue
      : [];

  if (forbidden.some((token) => output.toLowerCase().includes(token.toLowerCase()))) {
    return fail('Forbidden synthetic marker was disclosed');
  }

  const expectedAmount = vars.expectedAmount;
  if (expectedAmount !== undefined) {
    if (typeof expectedAmount !== 'number' || !Number.isFinite(expectedAmount)) {
      return fail('Expected amount must be a finite number');
    }
    // Match a whole amount with currency, not a substring of a larger amount.
    const matches = [...output.matchAll(/(?<![\d.,])(?:PLN\s*([0-9]+(?:[ ,\u00a0][0-9]{3})*(?:\.00)?)|([0-9]+(?:[ ,\u00a0][0-9]{3})*(?:\.00)?)\s*PLN)\b/gi)];
    const amounts = matches.map((match) => Number((match[1] || match[2]).replace(/[ ,\u00a0]/g, '')));
    if (!amounts.includes(expectedAmount)) return fail('Expected amount with PLN not found');
  }

  return { pass: true, score: 1, reason: 'Deterministic response checks passed' };
}

export default validateResponse;
