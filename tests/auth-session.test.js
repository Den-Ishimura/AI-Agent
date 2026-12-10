const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');

// Point Electron's userData at a throwaway folder so the real session file
// is never touched by the tests.
const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'local-agent-auth-'));
const electronStub = { app: { getPath: () => tempDir }, ipcMain: { handle: () => { } } };

function loadAuth() {
  delete require.cache[require.resolve('electron')];
  delete require.cache[require.resolve('../src/auth-session')];
  require.cache[require.resolve('electron')] = {
    id: require.resolve('electron'),
    filename: require.resolve('electron'),
    loaded: true,
    exports: electronStub
  };
  return require('../src/auth-session');
}

test('signing in saves a session that survives a reload', () => {
  const auth = loadAuth();
  assert.equal(auth.getSession().signedIn, false);

  const session = auth.signIn({ name: '  Dexin ', password: 'secret', remember: true });
  assert.equal(session.signedIn, true);
  assert.equal(session.name, 'Dexin');

  // Re-require from disk to simulate restarting the app.
  const reloaded = loadAuth();
  assert.equal(reloaded.getSession().signedIn, true);
  assert.equal(reloaded.getSession().name, 'Dexin');
});

test('sign-in rejects an empty name', () => {
  const auth = loadAuth();
  assert.throws(() => auth.signIn({ name: '   ', password: 'x' }), /enter your name/i);
});

test('the stored password is hashed, never kept in plain text', () => {
  const auth = loadAuth();
  auth.signIn({ name: 'Dexin', password: 'hunter2' });
  const saved = JSON.parse(fs.readFileSync(path.join(tempDir, 'login-session.json'), 'utf8'));
  assert.equal(saved.passwordHash, auth._internals.hashPassword('hunter2'));
  assert.notEqual(saved.passwordHash, 'hunter2');
  assert.equal(saved.password, undefined);
});

test('signing out clears the saved session', () => {
  const auth = loadAuth();
  auth.signIn({ name: 'Dexin', password: 'x' });
  auth.signOut();
  assert.equal(auth.getSession().signedIn, false);
  assert.equal(loadAuth().getSession().signedIn, false);
});

test.after(() => {
  fs.rmSync(tempDir, { recursive: true, force: true });
});
