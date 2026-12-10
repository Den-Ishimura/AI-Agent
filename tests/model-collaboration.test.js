const test = require('node:test');
const assert = require('node:assert/strict');
const { shouldUseCollaboration } = require('../src/model-collaboration');

test('keeps short everyday prompts on one model', () => {
  assert.equal(shouldUseCollaboration('Hello, how are you?'), false);
  assert.equal(shouldUseCollaboration('Open YouTube'), false);
});

test('uses both models when collaboration or complexity is explicit', () => {
  assert.equal(shouldUseCollaboration('Please give this a second opinion.'), true);
  assert.equal(shouldUseCollaboration('Do a comprehensive review.'), true);
  assert.equal(shouldUseCollaboration('Run both local AIs for this.'), true);
});

test('uses both models for long or multi-step tasks', () => {
  const longPrompt = Array(50).fill('Please carefully explain this request').join(' ');
  const detailedPrompt = 'Please analyze and compare the following approaches, discuss their tradeoffs, recommend one, and explain the implementation steps clearly.';

  assert.equal(shouldUseCollaboration(longPrompt), true);
  assert.equal(shouldUseCollaboration(detailedPrompt), true);
});

test('uses both models for substantial document edits', () => {
  assert.equal(shouldUseCollaboration('Rewrite this', 'x'.repeat(2000)), true);
  assert.equal(shouldUseCollaboration('Rewrite this', 'A short document.'), false);
});

test('uses the second model for a detailed image task', () => {
  assert.equal(shouldUseCollaboration('Analyze this image carefully', '', true), true);
  assert.equal(shouldUseCollaboration('What is this?', '', true), false);
});
