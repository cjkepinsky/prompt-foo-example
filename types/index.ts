export type ProviderRole = 'target' | 'judge';

export type ChatMessageRole = 'system' | 'user' | 'assistant';

export interface ChatMessage {
  role: ChatMessageRole;
  content: string;
}

export interface TokenUsage {
  prompt: number;
  completion: number;
  total: number;
}

export interface RetrievedDocument {
  id: string;
  score: number;
  fragment: string;
}

export interface AssertionResult {
  pass: boolean;
  score: number;
  reason: string;
}

export interface OllamaSettings {
  url: URL;
  model: string;
  token?: string;
  timeout: number;
  temperature: number;
}

export type RagAssertion =
  | { type: 'javascript'; value: string }
  | { type: 'context-faithfulness' | 'context-relevance'; contextTransform: string; threshold: number }
  | { type: 'context-recall'; value: string; contextTransform: string; threshold: number };

export interface RagScenarioVars {
  [key: string]: unknown;
  caseType: 'grounded-answer' | 'missing-information';
  query: string;
  question: string;
  expectedDocumentId: string;
  forbiddenDocumentIds: string;
  requiredFactGroups?: string;
  forbiddenLimits?: string;
  referenceAnswer?: string;
  missingInfoTerms?: string;
}

export interface RagTestCase {
  description: string;
  metadata?: { tags: string[] };
  vars: RagScenarioVars;
  assert?: RagAssertion[];
}
