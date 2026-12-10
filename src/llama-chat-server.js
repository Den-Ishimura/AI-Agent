const fs = require('fs');
const http = require('http');
const path = require('path');

const OLLAMA_HOST = '127.0.0.1';
const OLLAMA_PORT = 11434;
const LLAMA_CHAT_PORT = 34191;
const CHAT_ASSETS = path.join(__dirname, 'llama-chat');
const WORKSPACE_ASSETS = __dirname;

const CONTENT_TYPES = {
  '.css': 'text/css; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.ico': 'image/x-icon',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.webmanifest': 'application/manifest+json',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2'
};

function sendJson(response, statusCode, payload) {
  if (response.headersSent || response.destroyed) return;
  const body = JSON.stringify(payload);
  response.writeHead(statusCode, {
    'Content-Length': Buffer.byteLength(body),
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store'
  });
  response.end(body);
}

function getDefaultProps() {
  return {
    default_generation_settings: {
      id: 0,
      id_task: 0,
      n_ctx: 4096,
      speculative: false,
      is_processing: false,
      params: {
        n_predict: 256,
        seed: -1,
        temperature: 0.2,
        dynatemp_range: 0,
        dynatemp_exponent: 1,
        top_k: 40,
        top_p: 0.95,
        min_p: 0,
        top_n_sigma: -1,
        xtc_probability: 0,
        xtc_threshold: 0.1,
        typ_p: 1,
        repeat_last_n: 64,
        repeat_penalty: 1,
        presence_penalty: 0,
        frequency_penalty: 0,
        dry_multiplier: 0,
        dry_base: 1.75,
        dry_allowed_length: 2,
        dry_penalty_last_n: -1,
        dry_sequence_breakers: ['\n', ':', '"', '*'],
        mirostat: 0,
        mirostat_tau: 5,
        mirostat_eta: 0.1,
        stop: [],
        max_tokens: 256,
        n_keep: 0,
        n_discard: 0,
        ignore_eos: false,
        stream: true,
        logit_bias: [],
        n_probs: 0,
        min_keep: 0,
        grammar: '',
        grammar_lazy: false,
        grammar_triggers: [],
        preserved_tokens: [],
        chat_format: '',
        reasoning_format: 'none',
        reasoning_in_content: false,
        generation_prompt: '',
        samplers: [],
        backend_sampling: false,
        'speculative.n_max': 0,
        'speculative.n_min': 0,
        'speculative.p_min': 0,
        timings_per_token: false,
        post_sampling_probs: false,
        lora: []
      },
      prompt: '',
      next_token: {
        has_next_token: false,
        has_new_line: false,
        n_remain: 0,
        n_decoded: 0,
        stopping_word: ''
      }
    },
    total_slots: 1,
    model_path: 'Ollama',
    role: 'model',
    chat_template: '',
    bos_token: '',
    eos_token: '',
    build_info: 'Local Agent Ollama adapter'
  };
}

async function fetchModelCapabilities(modelId) {
  const response = await fetch(`http://${OLLAMA_HOST}:${OLLAMA_PORT}/api/show`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ model: modelId }),
    signal: AbortSignal.timeout(10000)
  });
  if (!response.ok) {
    throw new Error(`Ollama could not inspect model "${modelId}" (HTTP ${response.status}).`);
  }
  const details = await response.json();
  return {
    capabilities: Array.isArray(details.capabilities)
      ? details.capabilities.filter(value => typeof value === 'string')
      : [],
    details: details.details || {}
  };
}

async function listOllamaModels(response) {
  const upstream = await fetch(`http://${OLLAMA_HOST}:${OLLAMA_PORT}/v1/models`, {
    signal: AbortSignal.timeout(10000)
  });
  if (!upstream.ok) {
    sendJson(response, upstream.status, { error: `Ollama returned HTTP ${upstream.status}.` });
    return;
  }

  const payload = await upstream.json();
  if (!Array.isArray(payload.data)) {
    throw new Error('Ollama returned an invalid OpenAI-compatible model list.');
  }

  const models = await Promise.all(payload.data.map(async item => {
    if (!item || typeof item.id !== 'string' || !item.id) {
      throw new Error('Ollama returned a model without a valid id.');
    }

    const metadata = await fetchModelCapabilities(item.id);
    const inputModalities = ['text'];
    if (metadata.capabilities.includes('vision')) inputModalities.push('image');

    return {
      data: {
        ...item,
        architecture: { input_modalities: inputModalities },
        status: { value: 'loaded' }
      },
      details: {
        model: item.id,
        name: item.id,
        capabilities: metadata.capabilities,
        details: metadata.details
      }
    };
  }));

  sendJson(response, 200, {
    ...payload,
    data: models.map(model => model.data),
    models: models.map(model => model.details)
  });
}

function proxyOllamaRequest(request, response, pathname, search) {
  const headers = {};
  for (const name of ['accept', 'authorization', 'content-type']) {
    if (request.headers[name]) headers[name] = request.headers[name];
  }

  const upstream = http.request({
    hostname: OLLAMA_HOST,
    port: OLLAMA_PORT,
    path: pathname + search,
    method: request.method,
    headers
  }, upstreamResponse => {
    const responseHeaders = {};
    for (const name of ['cache-control', 'content-length', 'content-type']) {
      if (upstreamResponse.headers[name]) responseHeaders[name] = upstreamResponse.headers[name];
    }
    response.writeHead(upstreamResponse.statusCode || 502, responseHeaders);
    upstreamResponse.pipe(response);
  });

  upstream.on('error', error => {
    console.error('Ollama request failed:', error);
    sendJson(response, 502, {
      error: 'Ollama is unavailable. Start Ollama and try again.'
    });
  });
  request.on('aborted', () => upstream.destroy());
  response.on('close', () => {
    if (!response.writableEnded) upstream.destroy();
  });
  request.pipe(upstream);
}

// Files the Local Agent workspace needs (index.html, styles.css, renderer.js, ...)
// so the workspace can be loaded over http:// instead of file://. This lets the
// workspace and the embedded Llama Chat panel share one server and one window.
const WORKSPACE_CONTENT_TYPES = {
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.webmanifest': 'application/manifest+json'
};
const WORKSPACE_PAGES = new Set(['/workspace', '/workspace/', '/workspace/index.html']);
const NODE_MODULES_ROOT = path.resolve(WORKSPACE_ASSETS, '..', 'node_modules');

// The workspace references two browser vendor bundles via "../node_modules/...".
// Under file:// those resolved directly; over http:// we serve them here.
function serveNodeModuleFile(request, response, pathname) {
  let decodedPath;
  try {
    decodedPath = decodeURIComponent(pathname);
  } catch {
    sendJson(response, 400, { error: 'Invalid URL path.' });
    return;
  }

  const relative = decodedPath.replace(/^\/node_modules\/?/, '');
  const filePath = path.resolve(NODE_MODULES_ROOT, relative);
  const relativeToRoot = path.relative(NODE_MODULES_ROOT, filePath);
  if (relativeToRoot.startsWith('..') || path.isAbsolute(relativeToRoot)) {
    sendJson(response, 403, { error: 'Path is outside node_modules.' });
    return;
  }

  fs.stat(filePath, (error, stats) => {
    if (error || !stats.isFile()) {
      sendJson(response, 404, { error: 'Module asset not found.' });
      return;
    }

    response.writeHead(200, {
      'Content-Length': stats.size,
      'Content-Type': WORKSPACE_CONTENT_TYPES[path.extname(filePath).toLowerCase()] || 'application/octet-stream',
      'Cache-Control': 'public, max-age=3600',
      'X-Content-Type-Options': 'nosniff'
    });
    if (request.method === 'HEAD') response.end();
    else fs.createReadStream(filePath).pipe(response);
  });
}

function serveWorkspaceFile(request, response, pathname) {
  let decodedPath;
  try {
    decodedPath = decodeURIComponent(pathname);
  } catch {
    sendJson(response, 400, { error: 'Invalid URL path.' });
    return;
  }

  const relative = WORKSPACE_PAGES.has(decodedPath)
    ? 'index.html'
    : decodedPath.replace(/^\/workspace\/?/, '');
  const filePath = path.resolve(WORKSPACE_ASSETS, relative);
  const relativeToAssets = path.relative(WORKSPACE_ASSETS, filePath);
  if (relativeToAssets.startsWith('..') || path.isAbsolute(relativeToAssets)) {
    sendJson(response, 403, { error: 'Path is outside the workspace directory.' });
    return;
  }

  fs.stat(filePath, (error, stats) => {
    if (error || !stats.isFile()) {
      sendJson(response, 404, { error: 'Workspace asset not found.' });
      return;
    }

    response.writeHead(200, {
      'Content-Length': stats.size,
      'Content-Type': WORKSPACE_CONTENT_TYPES[path.extname(filePath).toLowerCase()] || 'application/octet-stream',
      // Always revalidate workspace code so edits show up immediately and a stale
      // cached renderer.js can never hide new features.
      'Cache-Control': 'no-cache, no-store, must-revalidate',
      'X-Content-Type-Options': 'nosniff'
    });
    if (request.method === 'HEAD') response.end();
    else fs.createReadStream(filePath).pipe(response);
  });
}

function serveStaticFile(request, response, pathname) {
  let decodedPath;
  try {
    decodedPath = decodeURIComponent(pathname);
  } catch {
    sendJson(response, 400, { error: 'Invalid URL path.' });
    return;
  }

  const assetPath = decodedPath === '/llama-chat' || decodedPath === '/llama-chat/'
    ? '/llama-chat/index.html'
    : decodedPath;
  const relativePath = assetPath.replace(/^\/llama-chat\/?/, '');
  const filePath = path.resolve(CHAT_ASSETS, relativePath);
  const relativeToAssets = path.relative(CHAT_ASSETS, filePath);
  if (relativeToAssets.startsWith('..') || path.isAbsolute(relativeToAssets)) {
    sendJson(response, 403, { error: 'Path is outside the chat assets directory.' });
    return;
  }

  fs.stat(filePath, (error, stats) => {
    if (error || !stats.isFile()) {
      sendJson(response, 404, { error: 'Chat asset not found.' });
      return;
    }

    response.writeHead(200, {
      'Content-Length': stats.size,
      'Content-Type': CONTENT_TYPES[path.extname(filePath).toLowerCase()] || 'application/octet-stream',
      'Cache-Control': path.basename(filePath) === 'index.html' ? 'no-cache' : 'public, max-age=3600',
      'Content-Security-Policy': "frame-ancestors 'self'",
      'X-Content-Type-Options': 'nosniff'
    });
    if (request.method === 'HEAD') response.end();
    else fs.createReadStream(filePath).pipe(response);
  });
}

async function handleRequest(request, response) {
  const url = new URL(request.url, 'http://127.0.0.1');
  const appPath = url.pathname.startsWith('/llama-chat/')
    ? url.pathname.slice('/llama-chat'.length)
    : url.pathname;
  const origin = request.headers.origin;
  if (origin && origin !== `http://127.0.0.1:${LLAMA_CHAT_PORT}`) {
    sendJson(response, 403, { error: 'Requests must originate from the Local Agent app.' });
    return;
  }

  if (!['GET', 'HEAD', 'POST', 'DELETE'].includes(request.method)) {
    sendJson(response, 405, { error: 'Method not allowed.' });
    return;
  }

  if (url.pathname === '/' && request.method === 'GET') {
    const shellPath = path.join(__dirname, 'llama-chat-shell.html');
    const html = await fs.promises.readFile(shellPath);
    response.writeHead(200, {
      'Content-Length': html.length,
      'Content-Type': 'text/html; charset=utf-8',
      'Content-Security-Policy': "default-src 'self'; style-src 'self'; script-src 'self'; frame-src 'self'; frame-ancestors 'none'; object-src 'none'; base-uri 'none'",
      'X-Content-Type-Options': 'nosniff'
    });
    response.end(html);
    return;
  }

  if (url.pathname === '/login' && request.method === 'GET') {
    const loginPath = path.join(__dirname, 'login.html');
    const html = await fs.promises.readFile(loginPath);
    response.writeHead(200, {
      'Content-Length': html.length,
      'Content-Type': 'text/html; charset=utf-8',
      'Content-Security-Policy': "default-src 'self'; img-src 'self'; style-src 'self'; script-src 'self'; frame-ancestors 'none'; object-src 'none'; base-uri 'none'",
      'X-Content-Type-Options': 'nosniff'
    });
    response.end(html);
    return;
  }

  if (url.pathname === '/login.css' && request.method === 'GET') {
    const styles = await fs.promises.readFile(path.join(__dirname, 'login.css'));
    response.writeHead(200, {
      'Content-Length': styles.length,
      'Content-Type': 'text/css; charset=utf-8',
      'X-Content-Type-Options': 'nosniff'
    });
    response.end(styles);
    return;
  }

  if (url.pathname === '/login.js' && request.method === 'GET') {
    const script = await fs.promises.readFile(path.join(__dirname, 'login.js'));
    response.writeHead(200, {
      'Content-Length': script.length,
      'Content-Type': 'text/javascript; charset=utf-8',
      'X-Content-Type-Options': 'nosniff'
    });
    response.end(script);
    return;
  }

  if (url.pathname === '/login-logo.gif' && request.method === 'GET') {
    const logo = await fs.promises.readFile(path.join(__dirname, 'assets', 'local-agent-robot.gif'));
    response.writeHead(200, {
      'Content-Length': logo.length,
      'Content-Type': 'image/gif',
      'Cache-Control': 'public, max-age=3600',
      'X-Content-Type-Options': 'nosniff'
    });
    response.end(logo);
    return;
  }

  if (url.pathname === '/llama-chat-shell.js' && request.method === 'GET') {
    const script = await fs.promises.readFile(path.join(__dirname, 'llama-chat-shell.js'));
    response.writeHead(200, {
      'Content-Length': script.length,
      'Content-Type': 'text/javascript; charset=utf-8',
      'X-Content-Type-Options': 'nosniff'
    });
    response.end(script);
    return;
  }

  if (url.pathname === '/llama-chat-shell.css' && request.method === 'GET') {
    const styles = await fs.promises.readFile(path.join(__dirname, 'llama-chat-shell.css'));
    response.writeHead(200, {
      'Content-Length': styles.length,
      'Content-Type': 'text/css; charset=utf-8',
      'X-Content-Type-Options': 'nosniff'
    });
    response.end(styles);
    return;
  }

  if (appPath === '/config.json' && request.method === 'GET') {
    sendJson(response, 200, { server: '' });
    return;
  }

  if (appPath === '/props' && request.method === 'GET') {
    sendJson(response, 200, getDefaultProps());
    return;
  }

  if (appPath === '/slots' && request.method === 'GET') {
    sendJson(response, 200, []);
    return;
  }

  if (appPath === '/v1/models' && request.method === 'GET') {
    await listOllamaModels(response);
    return;
  }

  if (appPath.startsWith('/v1/')) {
    proxyOllamaRequest(request, response, appPath, url.search);
    return;
  }

  if (url.pathname.startsWith('/llama-chat/')) {
    serveStaticFile(request, response, url.pathname);
    return;
  }

  if (url.pathname === '/workspace' || url.pathname === '/workspace/' || url.pathname.startsWith('/workspace/')) {
    serveWorkspaceFile(request, response, url.pathname);
    return;
  }

  if (url.pathname.startsWith('/node_modules/')) {
    serveNodeModuleFile(request, response, url.pathname);
    return;
  }

  sendJson(response, 404, { error: 'Not found.' });
}

function createLlamaChatServer() {
  let server = null;
  let url = null;

  return {
    get url() {
      return url;
    },
    async start() {
      if (server) return url;
      await fs.promises.access(path.join(CHAT_ASSETS, 'index.html'));
      server = http.createServer((request, response) => {
        handleRequest(request, response).catch(error => {
          console.error('Llama Chat adapter request failed:', error);
          sendJson(response, 500, { error: error.message || 'The local chat adapter failed.' });
        });
      });

      await new Promise((resolve, reject) => {
        server.once('error', reject);
        server.listen(LLAMA_CHAT_PORT, '127.0.0.1', resolve);
      });
      url = `http://127.0.0.1:${LLAMA_CHAT_PORT}/`;
      return url;
    },
    async stop() {
      if (!server) return;
      const current = server;
      server = null;
      url = null;
      await new Promise((resolve, reject) => {
        current.close(error => error ? reject(error) : resolve());
      });
    }
  };
}

module.exports = { createLlamaChatServer };
