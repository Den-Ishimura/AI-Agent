const LLAMA_MODEL_PREFIX = 'llama::';

function normalizeLlamaServerUrl(value) {
  if (typeof value !== 'string' || !value.trim()) {
    throw new Error('Enter a local llama.cpp server address.');
  }

  let url;
  try {
    url = new URL(value.trim());
  } catch {
    throw new Error('Enter a valid llama.cpp server address.');
  }

  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password ||
      url.search || url.hash || url.pathname !== '/') {
    throw new Error('Use a local HTTP(S) server address without credentials or a path.');
  }

  const hostname = url.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  const isLoopback = hostname === 'localhost' || hostname.endsWith('.localhost') ||
    /^127(?:\.\d{1,3}){3}$/.test(hostname) ||
    hostname === '::1' || hostname === '0:0:0:0:0:0:0:1' ||
    hostname.startsWith('::ffff:127.');
  if (!isLoopback) {
    throw new Error('For privacy, llama.cpp must use a loopback address on this PC.');
  }

  return url.origin;
}

function isLlamaModelSelection(value) {
  return typeof value === 'string' && value.startsWith(LLAMA_MODEL_PREFIX);
}

function getLlamaModelName(value) {
  return isLlamaModelSelection(value) ? value.slice(LLAMA_MODEL_PREFIX.length) : '';
}

function toLlamaChatMessages(messages) {
  return messages.map(message => {
    const { images, imageMimeTypes, ...rest } = message;
    if (!Array.isArray(images) || !images.length) return rest;

    const content = [];
    if (typeof message.content === 'string' && message.content) {
      content.push({ type: 'text', text: message.content });
    }
    images.forEach((image, index) => {
      if (typeof image !== 'string' || !image) return;
      const mimeType = Array.isArray(imageMimeTypes) && /^image\/(?:png|jpeg|webp|gif|bmp)$/i.test(imageMimeTypes[index] || '')
        ? imageMimeTypes[index]
        : 'image/png';
      content.push({
        type: 'image_url',
        image_url: { url: `data:${mimeType};base64,${image}` }
      });
    });
    return { ...rest, content };
  });
}

function extractLlamaContent(payload) {
  const content = payload && payload.choices && payload.choices[0] &&
    payload.choices[0].message && payload.choices[0].message.content;
  if (typeof content === 'string') return content;
  if (Array.isArray(content)) {
    return content
      .filter(part => part && typeof part.text === 'string')
      .map(part => part.text)
      .join('');
  }
  throw new Error('llama.cpp returned an empty or unsupported chat response.');
}

function isConnectionFailure(error) {
  if (!error || error.name === 'AbortError' || error.name === 'TimeoutError') return false;
  const connectionCodes = new Set([
    'ECONNREFUSED', 'ECONNRESET', 'EHOSTUNREACH', 'ENETUNREACH', 'ENOTFOUND', 'ETIMEDOUT'
  ]);
  let current = error;
  for (let depth = 0; current && depth < 5; depth += 1) {
    if (connectionCodes.has(current.code)) return true;
    current = current.cause;
  }
  return error.name === 'TypeError' && /fetch failed|failed to fetch/i.test(error.message || '');
}

module.exports = {
  LLAMA_MODEL_PREFIX,
  normalizeLlamaServerUrl,
  isLlamaModelSelection,
  getLlamaModelName,
  toLlamaChatMessages,
  extractLlamaContent,
  isConnectionFailure
};
