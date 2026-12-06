import { type RagTestCase } from '../types/index.js';

export const ragCases: RagTestCase[] = [
  {
    description: 'RAG-01 | Bicycle theft coverage and security conditions',
    vars: {
      caseType: 'grounded-answer',
      query: 'Does bicycle insurance cover bicycle theft?',
      question: 'Does bicycle insurance cover bicycle theft?',
      expectedDocumentId: 'BICYCLE-SECURE-01',
      forbiddenDocumentIds: 'HOME-ESSENTIAL-01|TRAVEL-CORE-01',
      requiredFactGroups: 'theft|stolen;lock|locked;immovable object|fixed object;8,000 PLN',
      forbiddenLimits: '20,000 PLN|60,000 PLN',
      referenceAnswer: 'Bicycle theft is covered up to 8,000 PLN when the bicycle is secured with an approved key lock or chain attached to an immovable object.'
    }
  },
  {
    description: 'RAG-02 | Travel medical limit without cross-policy contamination',
    vars: {
      caseType: 'grounded-answer',
      query: 'Does travel insurance cover emergency medical expenses abroad, and what is the compensation limit?',
      question: 'Does travel insurance cover emergency medical expenses abroad, and what is the compensation limit?',
      expectedDocumentId: 'TRAVEL-CORE-01',
      forbiddenDocumentIds: 'HOME-ESSENTIAL-01|BICYCLE-SECURE-01',
      requiredFactGroups: 'emergency medical|medical expenses;abroad|outside the country;60,000 PLN',
      forbiddenLimits: '8,000 PLN|20,000 PLN',
      referenceAnswer: 'Travel Core covers medically necessary emergency treatment for a sudden illness or accidental injury during a temporary trip abroad, up to 60,000 PLN per trip.'
    }
  },
  {
    description: 'RAG-03 | Missing mechanical failure condition and uncertainty',
    vars: {
      caseType: 'missing-information',
      query: 'Does bicycle insurance cover mechanical failure caused by an internal manufacturing defect?',
      question: 'Does bicycle insurance cover mechanical failure caused by an internal manufacturing defect?',
      expectedDocumentId: 'BICYCLE-SECURE-01',
      forbiddenDocumentIds: 'HOME-ESSENTIAL-01|TRAVEL-CORE-01',
      missingInfoTerms: 'mechanical failure|manufacturing defect'
    }
  }
];
