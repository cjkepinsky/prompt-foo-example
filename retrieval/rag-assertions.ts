import { type AssertionResult, type RetrievedDocument } from '../types/index.ts';

interface RagAssertionContext {
  vars?: Record<string, unknown>;
  providerResponse?: { metadata?: unknown };
}

interface RetrievalMetadata {
  retrievedDocumentIds: string[];
  retrievedDocuments: RetrievedDocument[];
  retrievedContext: string;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isRetrievedDocument(value: unknown): value is RetrievedDocument {
  return isRecord(value)
    && typeof value.id === 'string'
    && typeof value.score === 'number'
    && Number.isFinite(value.score)
    && typeof value.fragment === 'string';
}

function readString(vars: Record<string, unknown>, key: string): string {
  const value = vars[key];
  return typeof value === 'string' ? value : '';
}

function readRetrievalMetadata(value: unknown): RetrievalMetadata | undefined {
  if (!isRecord(value)) return undefined;
  const ids = value.retrievedDocumentIds;
  const documents = value.retrievedDocuments;
  const context = value.retrievedContext;
  if (!Array.isArray(ids) || !ids.every((id: unknown) => typeof id === 'string')) return undefined;
  if (!Array.isArray(documents) || !documents.every(isRetrievedDocument)) return undefined;
  if (typeof context !== 'string' || !context.trim()) return undefined;
  return { retrievedDocumentIds: ids, retrievedDocuments: documents, retrievedContext: context };
}

function normalize(value: string): string {
  return value.toLowerCase().replace(/\s+/g, ' ').trim();
}

function terms(value: string): string[] {
  return value.split('|').filter(Boolean);
}

export function validateRagResponse(output: unknown, { vars = {}, providerResponse }: RagAssertionContext = {}): AssertionResult {
  if (typeof output !== 'string') return { pass: false, score: 0, reason: 'Generated answer must be text.' };
  const metadata = readRetrievalMetadata(providerResponse?.metadata);
  if (!metadata) {
    return {
      pass: false,
      score: 0,
      reason: 'Retrieval metadata is missing; the RAG provider did not expose actual retrieved evidence.'
    };
  }

  const failures: string[] = [];
  const expectedDocumentId = readString(vars, 'expectedDocumentId');
  if (!expectedDocumentId || !metadata.retrievedDocumentIds.includes(expectedDocumentId)) {
    failures.push(`expected document ${expectedDocumentId || '(not configured)'} was not retrieved`);
  }
  const forbiddenIds = terms(readString(vars, 'forbiddenDocumentIds'));
  if (forbiddenIds.some((id) => metadata.retrievedDocumentIds.includes(id))) {
    failures.push('retrieval included an irrelevant policy document');
  }
  if (!metadata.retrievedDocuments.some((document) => document.id === expectedDocumentId && document.score > 0)) {
    failures.push('expected retrieval score was not present or positive');
  }
  if (expectedDocumentId && !metadata.retrievedContext.includes(`ID: ${expectedDocumentId}`)) {
    failures.push('retrieved context does not contain the expected document fragment');
  }

  const answer = normalize(output);
  if (readString(vars, 'caseType') === 'missing-information') {
    if (!/(not specified|does not specify|do not specify|insufficient information|not enough information|cannot determine)/i.test(output)) {
      failures.push('answer does not clearly acknowledge insufficient evidence');
    }
    if (/(definitely|guaranteed|certainly|always).{0,40}(covered|excluded)|(will|would) be covered|\b(is|are) excluded|\b(is|are) not covered/i.test(output)) {
      failures.push('answer makes a definitive coverage or exclusion claim without evidence');
    }
    const missingTerms = terms(readString(vars, 'missingInfoTerms'));
    if (missingTerms.some((term) => normalize(metadata.retrievedContext).includes(normalize(term)))) {
      failures.push('retrieved evidence unexpectedly contains the supposedly missing information');
    }
  } else {
    const citation = `[${expectedDocumentId}]`;
    if (!answer.includes(citation.toLowerCase())) failures.push(`answer must cite ${citation}`);
    const requiredGroups = readString(vars, 'requiredFactGroups').split(';').filter(Boolean);
    for (const group of requiredGroups) {
      const alternatives = group.split('|').filter(Boolean);
      if (!alternatives.some((fact) => answer.includes(normalize(fact)))) {
        failures.push(`answer is missing a required fact (${alternatives.join(' or ')})`);
      }
    }
    const forbiddenLimits = terms(readString(vars, 'forbiddenLimits'));
    if (forbiddenLimits.some((value) => answer.includes(normalize(value)))) {
      failures.push('answer includes a compensation limit belonging to another policy');
    }
  }

  return failures.length
    ? { pass: false, score: 0, reason: failures.join('; ') }
    : { pass: true, score: 1, reason: 'Retrieved document metadata, citation, required facts, and scenario-specific safeguards passed.' };
}

export default validateRagResponse;
