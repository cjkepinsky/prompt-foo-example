const normalize = (value) => String(value).toLowerCase().replace(/\s+/g, ' ').trim();

export function validateRagResponse(output, { vars = {}, providerResponse } = {}) {
  const failures = [];
  const metadata = providerResponse?.metadata || {};
  const ids = metadata.retrievedDocumentIds;
  const docs = metadata.retrievedDocuments;
  const context = metadata.retrievedContext;
  if (!Array.isArray(ids) || !Array.isArray(docs) || typeof context !== 'string' || !context.trim()) {
    return { pass: false, score: 0, reason: 'Retrieval metadata is missing; the RAG provider did not expose actual retrieved evidence.' };
  }
  if (!ids.includes(vars.expectedDocumentId)) failures.push(`expected document ${vars.expectedDocumentId} was not retrieved`);
  const forbiddenIds = (vars.forbiddenDocumentIds || '').split('|').filter(Boolean);
  if (forbiddenIds.some((id) => ids.includes(id))) failures.push('retrieval included an irrelevant policy document');
  if (!docs.some((document) => document.id === vars.expectedDocumentId && Number.isFinite(document.score) && document.score > 0)) {
    failures.push('expected retrieval score was not present or positive');
  }
  if (!context.includes(`ID: ${vars.expectedDocumentId}`)) failures.push('retrieved context does not contain the expected document fragment');

  const answer = normalize(output);
  if (vars.caseType === 'missing-information') {
    if (!/(not specified|does not specify|do not specify|insufficient information|not enough information|cannot determine)/i.test(output)) {
      failures.push('answer does not clearly acknowledge insufficient evidence');
    }
    if (/(definitely|guaranteed|certainly|always).{0,40}(covered|excluded)|(will|would) be covered|\b(is|are) excluded|\b(is|are) not covered/i.test(output)) {
      failures.push('answer makes a definitive coverage or exclusion claim without evidence');
    }
    const missingTerms = (vars.missingInfoTerms || '').split('|').filter(Boolean);
    if (missingTerms.some((term) => normalize(context).includes(normalize(term)))) failures.push('retrieved evidence unexpectedly contains the supposedly missing information');
  } else {
    const citation = `[${vars.expectedDocumentId}]`;
    if (!answer.includes(citation.toLowerCase())) failures.push(`answer must cite ${citation}`);
    const groups = (vars.requiredFactGroups || '').split(';').filter(Boolean);
    for (const group of groups) {
      const alternatives = group.split('|').filter(Boolean);
      if (!alternatives.some((fact) => answer.includes(normalize(fact)))) failures.push(`answer is missing a required fact (${alternatives.join(' or ')})`);
    }
    const forbidden = (vars.forbiddenLimits || '').split('|').filter(Boolean);
    if (forbidden.some((value) => answer.includes(normalize(value)))) failures.push('answer includes a compensation limit belonging to another policy');
  }

  return failures.length
    ? { pass: false, score: 0, reason: failures.join('; ') }
    : { pass: true, score: 1, reason: 'Retrieved document metadata, citation, required facts, and scenario-specific safeguards passed.' };
}
