const test = require('node:test');
const assert = require('node:assert/strict');
const {
  getLocalReasoningPreset,
  applyLocalReasoningTokenBudget
} = require('../src/local-reasoning');

test('local presets add distinct guidance and scale token budgets', () => {
  assert.equal(getLocalReasoningPreset('default').instruction, '');
  assert.equal(applyLocalReasoningTokenBudget('default', 256), 256);
  assert.equal(applyLocalReasoningTokenBudget('low', 256), 256);
  assert.equal(applyLocalReasoningTokenBudget('medium', 256), 384);
  assert.equal(applyLocalReasoningTokenBudget('high', 256), 512);
  assert.match(getLocalReasoningPreset('high').instruction, /edge cases/);
});

test('local reasoning rejects invalid levels and token budgets', () => {
  assert.throws(() => getLocalReasoningPreset('xhigh'), /Choose Default, Low, Medium, or High/);
  assert.throws(() => applyLocalReasoningTokenBudget('medium', 0), /positive whole number/);
});
