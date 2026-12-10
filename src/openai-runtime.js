const OPENAI_MODEL_PREFIX = 'openai::';
const DEFAULT_OPENAI_BASE_URL = 'https://api.openai.com';
const DEFAULT_OPENAI_MODEL = 'gpt-4o-mini';
const REASONING_EFFORTS = new Set(['low', 'medium', 'high']);

// Models that can answer plain chat even if the key cannot list models.
const FALLBACK_OPENAI_MODELS = ['gpt-4o-mini', 'gpt-4o', 'gpt-4.1-mini', 'gpt-4.1'];

function isOpenAiModelSelection(value) {
  return typeof value === 'string' && value.startsWith(OPENAI_MODEL_PREFIX);
}

function getOpenAiModelName(value) {
  return isOpenAiModelSelection(value) ? value.slice(OPENAI_MODEL_PREFIX.length) : '';
}

function supportsReasoningEffort(model) {
  return typeof model === 'string' &&
    /^(?:o[1-9](?:-|$)|gpt-[5-9](?:[.-]|$))/i.test(model);
}

function normalizeReasoningEffort(value) {
  if (value === undefined || value === 'default') return 'default';
  if (REASONING_EFFORTS.has(value)) return value;
  throw new Error('Choose Default, Low, Medium, or High reasoning effort.');
}

// Accept OpenAI or any OpenAI-compatible endpoint; require https except for loopback.
function normalizeOpenAiBaseUrl(value) {
  const raw = typeof value === 'string' && value.trim() ? value.trim() : DEFAULT_OPENAI_BASE_URL;
  let url;
  try {
    url = new URL(raw);
  } catch {
    throw new Error('Enter a valid OpenAI API base URL.');
  }
  if (url.username || url.password || url.search || url.hash) {
    throw new Error('Use the API base URL without credentials, a query, or a fragment.');
  }
  const hostname = url.hostname.toLowerCase();
  const isLoopback = hostname === 'localhost' || /^127(?:\.\d{1,3}){3}$/.test(hostname) || hostname === '::1';
  if (url.protocol !== 'https:' && !(url.protocol === 'http:' && isLoopback)) {
    throw new Error('The API base URL must use https (http is allowed only for localhost).');
  }
  const trimmedPath = url.pathname.replace(/\/+$/, '').replace(/\/v1$/, '');
  return url.origin + trimmedPath;
}

async function listOpenAiModels(apiKey, baseUrl, timeout = 10000) {
  if (!apiKey) throw new Error('Add your OpenAI API key first.');
  const response = await fetch(baseUrl + '/v1/models', {
    headers: { Authorization: 'Bearer ' + apiKey },
    signal: AbortSignal.timeout(timeout)
  });
  if (!response.ok) {
    throw new Error('OpenAI returned HTTP ' + response.status + ' when listing models.');
  }
  const payload = await response.json();
  const models = Array.isArray(payload.data)
    ? payload.data
      .map(model => (model && typeof model.id === 'string' ? model.id : ''))
      .filter(id => id && !/embedding|audio|tts|whisper|dall-e|moderation|image/i.test(id))
      .sort()
    : [];
  return models.length ? models : FALLBACK_OPENAI_MODELS.slice();
}

// One chat completion. The rest of the app speaks JSON-in-a-string tool calls,
// which maps directly onto the OpenAI chat completions message shape.
async function requestOpenAiJson(apiKey, baseUrl, model, messages, maxTokens, signal, reasoningEffort = 'default') {
  if (!apiKey) throw new Error('Add your OpenAI API key in Settings to use ChatGPT.');
  const effort = normalizeReasoningEffort(reasoningEffort);
  if (effort !== 'default' && !supportsReasoningEffort(model)) {
    throw new Error('The selected OpenAI model does not support reasoning effort.');
  }
  const isReasoningModel = supportsReasoningEffort(model);
  const body = {
    model,
    messages: toOpenAiMessages(messages).map(message =>
      isReasoningModel && message.role === 'system'
        ? { ...message, role: 'developer' }
        : message
    ),
    stream: false
  };
  if (isReasoningModel) body.max_completion_tokens = maxTokens;
  else {
    body.temperature = 0.2;
    body.max_tokens = maxTokens;
  }
  if (effort !== 'default') body.reasoning_effort = effort;
  const response = await fetch(baseUrl + '/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: 'Bearer ' + apiKey
    },
    signal,
    body: JSON.stringify(body)
  });
  if (!response.ok) {
    const detail = (await response.text().catch(() => '')).slice(0, 300);
    throw new Error('OpenAI error ' + response.status + ': ' + detail);
  }
  const data = await response.json();
  const content = data && data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content;
  if (typeof content !== 'string' || !content.trim()) {
    throw new Error('OpenAI returned an empty chat response.');
  }
  return content;
}

function toOpenAiMessages(messages) {
  return messages.map(message => {
    const { images, imageMimeTypes, ...rest } = message;
    if (!Array.isArray(images) || !images.length) return rest;
    const content = [];
    if (typeof message.content === 'string' && message.content) content.push({ type: 'text', text: message.content });
    images.forEach((image, index) => {
      if (typeof image !== 'string' || !image) return;
      const mimeType = Array.isArray(imageMimeTypes) && imageMimeTypes[index] ? imageMimeTypes[index] : 'image/png';
      content.push({ type: 'image_url', image_url: { url: `data:${mimeType};base64,${image}` } });
    });
    return { ...rest, content };
  });
}

module.exports = {
  OPENAI_MODEL_PREFIX,
  DEFAULT_OPENAI_BASE_URL,
  DEFAULT_OPENAI_MODEL,
  isOpenAiModelSelection,
  getOpenAiModelName,
  supportsReasoningEffort,
  normalizeReasoningEffort,
  normalizeOpenAiBaseUrl,
  listOpenAiModels,
  requestOpenAiJson
};
