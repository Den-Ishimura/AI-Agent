const test = require('node:test');
const assert = require('node:assert/strict');
const {
  LLAMA_MODEL_PREFIX,
  normalizeLlamaServerUrl,
  isLlamaModelSelection,
  getLlamaModelName,
  toLlamaChatMessages,
  extractLlamaContent,
  isConnectionFailure
} = require('../src/llama-runtime');

test('llama.cpp server URLs are restricted to local loopback addresses', () => {
  assert.equal(normalizeLlamaServerUrl('http://127.0.0.1:8080/'), 'http://127.0.0.1:8080');
  assert.equal(normalizeLlamaServerUrl('http://localhost:8080'), 'http://localhost:8080');
  assert.throws(() => normalizeLlamaServerUrl('https://example.com'), /loopback address/);
  assert.throws(() => normalizeLlamaServerUrl('http://localhost:8080/api'), /without credentials or a path/);
  assert.throws(() => normalizeLlamaServerUrl('http://user:pass@localhost:8080'), /without credentials or a path/);
});

test('llama.cpp model selections retain the model name', () => {
  const selection = LLAMA_MODEL_PREFIX + 'my-model';
  assert.equal(isLlamaModelSelection(selection), true);
  assert.equal(getLlamaModelName(selection), 'my-model');
  assert.equal(isLlamaModelSelection('qwen2.5'), false);
  assert.equal(getLlamaModelName('qwen2.5'), '');
});

test('messages with images are converted to OpenAI-compatible image parts', () => {
  const result = toLlamaChatMessages([{
    role: 'user',
    content: 'Describe this',
    images: ['YWJj'],
    imageMimeTypes: ['image/jpeg']
  }]);

  assert.deepEqual(result, [{
    role: 'user',
    content: [
      { type: 'text', text: 'Describe this' },
      { type: 'image_url', image_url: { url: 'data:image/jpeg;base64,YWJj' } }
    ]
  }]);
});

test('llama.cpp response content and offline fallback conditions are validated', () => {
  assert.equal(extractLlamaContent({ choices: [{ message: { content: '{"final":"ok"}' } }] }), '{"final":"ok"}');
  assert.equal(extractLlamaContent({ choices: [{ message: { content: [{ text: 'hello' }] } }] }), 'hello');
  assert.throws(() => extractLlamaContent({ choices: [] }), /empty or unsupported/);
  assert.equal(isConnectionFailure(Object.assign(new Error('refused'), { code: 'ECONNREFUSED' })), true);
  assert.equal(isConnectionFailure(Object.assign(new Error('cancelled'), { name: 'AbortError' })), false);
  assert.equal(isConnectionFailure(new Error('bad response')), false);
});
