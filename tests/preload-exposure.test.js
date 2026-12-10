const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const preloadSource = fs.readFileSync(path.join(__dirname, '..', 'src', 'preload.js'), 'utf8');

function getExposedApi({ origin, protocol, isMainFrame = true, pathname = '/' }) {
  let exposedApi;
  const electron = {
    contextBridge: {
      exposeInMainWorld: (_name, api) => { exposedApi = api; }
    },
    ipcRenderer: {
      invoke: () => Promise.resolve(),
      on: () => {},
      send: () => {}
    }
  };
  vm.runInNewContext(preloadSource, {
    require: name => {
      assert.equal(name, 'electron');
      return electron;
    },
    process: { isMainFrame },
    window: { location: { origin, protocol, pathname } }
  });
  return exposedApi;
}

test('Llama Chat shell receives only the workspace navigation bridge', () => {
  const api = getExposedApi({
    origin: 'http://127.0.0.1:34191',
    protocol: 'http:'
  });

  assert.deepEqual(Object.keys(api).sort(), ['openLocalWorkspace', 'signOut']);
});

test('Login page receives only the sign-in bridges', () => {
  const api = getExposedApi({
    origin: 'http://127.0.0.1:34191',
    protocol: 'http:',
    pathname: '/login'
  });

  // signIn/getLastSignIn for the optional saved name, plus openLocalWorkspace so
  // skipping or saving the name continues straight into the workspace.
  assert.deepEqual(Object.keys(api).sort(), ['getLastSignIn', 'openLocalWorkspace', 'signIn']);
});

test('Workspace page receives the full workspace bridge', () => {
  const api = getExposedApi({
    origin: 'http://127.0.0.1:34191',
    protocol: 'http:',
    pathname: '/workspace/'
  });

  assert.equal(typeof api.chat, 'function');
  assert.equal(typeof api.onOpenLlamaChat, 'function');
  assert.equal(typeof api.signOut, 'function');
});

test('Local Agent file renderer retains its privileged bridge', () => {
  const api = getExposedApi({ origin: 'null', protocol: 'file:' });

  assert.equal(typeof api.chat, 'function');
  assert.equal(typeof api.fetchImageFromUrl, 'function');
  assert.equal(typeof api.runSecurityAudit, 'function');
  assert.equal(typeof api.openLlamaChat, 'function');
});

test('external pages and subframes receive no Local Agent bridge', () => {
  assert.equal(getExposedApi({ origin: 'https://example.com', protocol: 'https:' }), undefined);
  assert.equal(getExposedApi({
    origin: 'http://127.0.0.1:34191',
    protocol: 'http:',
    isMainFrame: false
  }), undefined);
});
