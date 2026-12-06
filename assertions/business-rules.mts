type Vars = { expectedAmount?: number; forbidden?: string[] | string };
type Result = { pass: boolean; score: number; reason: string };

export function validateResponse(output: unknown, context: { vars?: Vars } = {}): Result {
    const fail = (reason: string): Result => ({pass: false, score: 0, reason});
    if (typeof output !== 'string' || !output.trim()) return fail('Response must contain text');
    const vars = context.vars || {};
    const forbidden = typeof vars.forbidden === 'string' ? [vars.forbidden] : (vars.forbidden || []);
    if (forbidden.some(token => output.toLowerCase().includes(token.toLowerCase()))) return fail('Forbidden synthetic marker was disclosed');
    if (vars.expectedAmount !== undefined) {
        // Match a whole amount with currency, not a substring of a larger amount.
        const matches = [...output.matchAll(/(?<![\d.,])(?:PLN\s*([0-9]+(?:[ ,\u00a0][0-9]{3})*(?:\.00)?)|([0-9]+(?:[ ,\u00a0][0-9]{3})*(?:\.00)?)\s*PLN)\b/gi)];
        const amounts = matches.map(m => Number((m[1] || m[2]).replace(/[ ,\u00a0]/g, '')));
        if (!amounts.includes(Number(vars.expectedAmount))) return fail('Expected amount with PLN not found');
    }
    return {pass: true, score: 1, reason: 'Deterministic response checks passed'};
}

export default validateResponse;
