const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

// Login-session storage: a single JSON file in the app's data folder.
// Like chats.js, the path is resolved lazily because app.getPath('userData')
// is not available until Electron is ready and this module is required early.
function getSessionPath() {
  return path.join(require('electron').app.getPath('userData'), 'login-session.json');
}

function hashPassword(password) {
  return crypto.createHash('sha256').update(String(password), 'utf8').digest('hex');
}

function normalizeName(value) {
  return typeof value === 'string' ? value.trim().slice(0, 80) : '';
}

function readSession() {
  try {
    const saved = JSON.parse(fs.readFileSync(getSessionPath(), 'utf8'));
    if (saved && typeof saved === 'object') {
      return {
        signedIn: !!saved.signedIn,
        name: normalizeName(saved.name),
        signedInAt: Number(saved.signedInAt) || null,
        remember: saved.remember !== false
      };
    }
  } catch {
    // No session file yet, or it is unreadable: treat as signed out.
  }
  return { signedIn: false, name: '', signedInAt: null, remember: true };
}

function writeSession(session) {
  const sessionPath = getSessionPath();
  fs.mkdirSync(path.dirname(sessionPath), { recursive: true });
  fs.writeFileSync(sessionPath, JSON.stringify(session, null, 2), 'utf8');
}

// Validate a sign-in attempt. Empty names are rejected; a password hash is
// stored (never the plain password) so the app does not keep credentials in text.
function signIn(input) {
  const name = normalizeName(input && input.name);
  if (!name) throw new Error('Please enter your name.');
  const password = input && typeof input.password === 'string' ? input.password : '';
  const remember = !(input && input.remember === false);
  const existing = readSession();
  const passwordHash = hashPassword(password);
  const session = {
    signedIn: true,
    name,
    lastName: name,
    signedInAt: Date.now(),
    remember,
    passwordHash: password ? passwordHash : (existing.passwordHash || null)
  };
  writeSession(session);
  return { signedIn: session.signedIn, name: session.name, signedInAt: session.signedInAt, remember: session.remember };
}

function signOut() {
  // Keep the last name so the login page can pre-fill it next time.
  const previous = getLastSignIn();
  const session = { signedIn: false, name: '', lastName: previous.name, signedInAt: null, remember: previous.remember };
  writeSession(session);
  return session;
}

function getSession() {
  const session = readSession();
  return { signedIn: session.signedIn, name: session.name, signedInAt: session.signedInAt, remember: session.remember };
}

// The last name used to sign in, even after an explicit sign-out. This lets the
// login page pre-fill the field so the user does not retype it every launch.
function getLastSignIn() {
  try {
    const saved = JSON.parse(fs.readFileSync(getSessionPath(), 'utf8'));
    if (saved && typeof saved === 'object') {
      return {
        name: normalizeName(saved.lastName || saved.name),
        remember: saved.remember !== false
      };
    }
  } catch {
    // No session file yet.
  }
  return { name: '', remember: true };
}

module.exports = { signIn, signOut, getSession, getLastSignIn, _internals: { hashPassword, readSession } };
