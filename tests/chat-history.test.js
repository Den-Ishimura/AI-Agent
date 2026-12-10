const assert = require('node:assert/strict');
const test = require('node:test');
const { normalizeChatHistory } = require('../src/chat-history');

test('unwraps saved final JSON and removes internal tool protocol messages', () => {
  const history = normalizeChatHistory([
    { role: 'user', content: 'hello there' },
    { role: 'assistant', content: '{"final":"Hi! What would you like me to do?"}' },
    { role: 'assistant', content: '{"tool":"read_file","args":{"path":"notes.txt"}}' },
    { role: 'user', content: 'Result of read_file: private file contents' },
    { role: 'user', content: 'Reply with ONLY one JSON object: {"tool": ...}' },
    { role: 'assistant', content: '{"final":"This is a user-facing answer."}\\n}' },
    { role: 'user', content: 'What next?' }
  ]);

  assert.deepEqual(history, [
    { role: 'user', content: 'hello there' },
    { role: 'assistant', content: 'Hi! What would you like me to do?' },
    { role: 'user', content: 'What next?' }
  ]);
});

test('preserves ordinary assistant JSON and non-array input is rejected', () => {
  const content = '{"example":{"value":1}}';
  assert.deepEqual(normalizeChatHistory([{ role: 'assistant', content }]), [
    { role: 'assistant', content }
  ]);
  assert.throws(() => normalizeChatHistory(null), /must be an array/i);
});
