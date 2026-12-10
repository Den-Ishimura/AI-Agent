const test = require('node:test');
const assert = require('node:assert/strict');
const {
  supportsReasoningEffort,
  requestOpenAiJson
} = require('../src/openai-runtime');

test('identifies OpenAI reasoning model families', () => {
  assert.equal(supportsReasoningEffort('o3-mini'), true);
  assert.equal(supportsReasoningEffort('gpt-5.5'), true);
  assert.equal(supportsReasoningEffort('gpt-6.2-astra'), true);
  assert.equal(supportsReasoningEffort('gpt-4o'), false);
  assert.equal(supportsReasoningEffort('qwen2.5'), false);
});

test('sends selected reasoning effort and omits Default', async () => {
  const originalFetch = global.fetch;
  const requests = [];
  global.fetch = async (_url, options) => {
    requests.push(JSON.parse(options.body));
    return {
      ok: true,
      json: async () => ({ choices: [{ message: { content: '{"final":"ok"}' } }] })
    };
  };
  try {
    const messages = [
      { role: 'system', content: 'Rules' },
      { role: 'user', content: 'Hi' }
    ];
    const args = ['key', 'https://api.example.test', 'gpt-5.5', messages, 100];
    await requestOpenAiJson(...args, undefined, 'high');
    await requestOpenAiJson(...args);
    await requestOpenAiJson('key', 'https://api.example.test', 'gpt-4o', [{ role: 'system', content: 'Rules' }], 100);
    assert.equal(requests[0].reasoning_effort, 'high');
    assert.equal(requests[0].max_completion_tokens, 100);
    assert.equal(Object.hasOwn(requests[0], 'max_tokens'), false);
    assert.equal(Object.hasOwn(requests[0], 'temperature'), false);
    assert.equal(requests[0].messages[0].role, 'developer');
    assert.equal(Object.hasOwn(requests[1], 'reasoning_effort'), false);
    assert.equal(requests[2].max_tokens, 100);
    assert.equal(requests[2].temperature, 0.2);
  } finally {
    global.fetch = originalFetch;
  }
});

test('rejects reasoning effort for unsupported models and invalid levels', async () => {
  await assert.rejects(
    requestOpenAiJson('key', 'https://api.example.test', 'gpt-4o', [], 100, undefined, 'high'),
    /does not support reasoning effort/
  );
  await assert.rejects(
    requestOpenAiJson('key', 'https://api.example.test', 'gpt-5.5', [], 100, undefined, 'xhigh'),
    /Choose Default, Low, Medium, or High/
  );
});
