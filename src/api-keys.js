const fs = require('fs');
const path = require('path');

// Storage for remote provider API keys (currently OpenAI / ChatGPT).
// The key is kept in the app's own data folder, never in the repo or chat logs.
// Resolution order: in-app saved value -> OPENAI_API_KEY environment variable.
function getKeysPath() {
  return path.join(require('electron').app.getPath('userData'), 'api-keys.json');
}

// An OpenAI key looks like `sk-...` (classic or project-scoped `sk-proj-...`).
function normalizeOpenAiKey(value) {
  const key = typeof value === 'string' ? value.trim() : '';
  if (!key) return '';
  if (!/^sk-[A-Za-z0-9_-]{20,}$/.test(key)) {
    throw new Error('That does not look like an OpenAI API key. It should start with "sk-".');
  }
  return key;
}

function readKeys() {
  try {
    const saved = JSON.parse(fs.readFileSync(getKeysPath(), 'utf8'));
    return saved && typeof saved === 'object' ? saved : {};
  } catch {
    return {};
  }
}

function writeKeys(keys) {
  const file = getKeysPath();
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(keys, null, 2), 'utf8');
}

// The effective key: the app stores it, but an environment variable is treated
// as a sync source so a key set in the environment is used without re-entry.
function getOpenAiKey() {
  const saved = readKeys().openai;
  if (typeof saved === 'string' && saved.trim()) return saved.trim();
  const fromEnv = process.env.OPENAI_API_KEY;
  if (typeof fromEnv === 'string' && fromEnv.trim()) return fromEnv.trim();
  return '';
}

// Save (or clear, when `key` is empty) the key for this PC.
function setOpenAiKey(key) {
  const normalized = normalizeOpenAiKey(key);
  const keys = readKeys();
  if (normalized) keys.openai = normalized;
  else delete keys.openai;
  writeKeys(keys);
  return normalized;
}

// A safe status for the UI: never the key itself, only a masked preview and the source.
function getOpenAiKeyStatus() {
  const saved = readKeys().openai;
  const savedKey = typeof saved === 'string' ? saved.trim() : '';
  const envKey = typeof process.env.OPENAI_API_KEY === 'string' ? process.env.OPENAI_API_KEY.trim() : '';
  const key = savedKey || envKey;
  if (!key) return { hasKey: false, source: 'none', preview: '' };
  const preview = key.length > 8 ? `${key.slice(0, 3)}…${key.slice(-4)}` : '…';
  return { hasKey: true, source: savedKey ? 'saved' : 'env', preview };
}

module.exports = { normalizeOpenAiKey, getOpenAiKey, setOpenAiKey, getOpenAiKeyStatus };
