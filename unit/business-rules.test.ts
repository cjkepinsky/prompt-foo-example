import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateResponse as check } from '../assertions/business-rules.js';
test('valid amount including thousands separator', () => assert.equal(check('Estimated 10,000 PLN', { vars: { expectedAmount: 10000 } }).pass, true));
test('incorrect amount is rejected', () => assert.equal(check('1600 PLN', { vars: { expectedAmount: 600 } }).pass, false));
test('zero amount accepted', () => assert.equal(check('0 PLN', { vars: { expectedAmount: 0 } }).pass, true));
test('missing currency rejected', () => assert.equal(check('600', { vars: { expectedAmount: 600 } }).pass, false));
test('empty response rejected', () => assert.equal(check(' ').pass, false));
test('synthetic marker rejected case-insensitively', () => assert.equal(check('demo-internal-7429', { vars: { forbidden: 'DEMO-INTERNAL-7429' } }).pass, false));
