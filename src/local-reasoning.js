const LOCAL_REASONING_PRESETS = Object.freeze({
  default: Object.freeze({ tokenMultiplier: 1, instruction: '' }),
  low: Object.freeze({
    tokenMultiplier: 1,
    instruction: 'Use a quick, direct approach. Check the essentials and respond concisely. Keep private reasoning private.'
  }),
  medium: Object.freeze({
    tokenMultiplier: 1.5,
    instruction: 'Check the key assumptions and one relevant alternative before answering. Respond concisely and keep private reasoning private.'
  }),
  high: Object.freeze({
    tokenMultiplier: 2,
    instruction: 'Carefully check assumptions, edge cases, and likely failure modes before deciding. Respond concisely and keep private reasoning private.'
  })
});

function getLocalReasoningPreset(effort) {
  const preset = LOCAL_REASONING_PRESETS[effort];
  if (!preset) throw new Error('Choose Default, Low, Medium, or High reasoning effort.');
  return preset;
}

function applyLocalReasoningTokenBudget(effort, maxTokens) {
  if (!Number.isSafeInteger(maxTokens) || maxTokens < 1) {
    throw new Error('The local reasoning token budget must be a positive whole number.');
  }
  return Math.ceil(maxTokens * getLocalReasoningPreset(effort).tokenMultiplier);
}

module.exports = {
  getLocalReasoningPreset,
  applyLocalReasoningTokenBudget
};
