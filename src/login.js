const form = document.getElementById('loginForm');
const nameInput = document.getElementById('loginName');
const rememberInput = document.getElementById('loginRemember');
const errorEl = document.getElementById('loginError');
const submitButton = document.getElementById('loginSubmit');

form.addEventListener('submit', async event => {
  event.preventDefault();
  errorEl.textContent = '';
  submitButton.disabled = true;
  try {
    const session = await window.agent.signIn({
      name: nameInput.value,
      remember: rememberInput.checked
    });
    // Mirror the choice in this page's own storage so the name can be pre-filled
    // next launch; it is removed when the user opts out of being remembered.
    try {
      if (session && session.name && session.remember) localStorage.setItem('local-agent-name', session.name);
      else localStorage.removeItem('local-agent-name');
    } catch { /* storage unavailable */ }
    // No gate: continue straight into the workspace after the optional name is set.
    await window.agent.openLocalWorkspace();
  } catch (error) {
    errorEl.textContent = error && error.message ? error.message : 'Could not sign in.';
    submitButton.disabled = false;
    nameInput.focus();
  }
});

// Pre-fill the last saved name so it does not have to be retyped every launch.
(async () => {
  try {
    let last = null;
    try {
      const stored = localStorage.getItem('local-agent-name');
      if (stored) last = { name: stored, remember: true };
    } catch { /* storage unavailable */ }
    if (!last) last = await window.agent.getLastSignIn();
    if (last && last.name) {
      nameInput.value = last.name;
      if (typeof last.remember === 'boolean') rememberInput.checked = last.remember;
    }
  } catch (error) {
    console.warn('Could not load the last saved name:', error);
  }
  nameInput.focus();
})();

// Leaving this optional name page without setting anything just returns to the app.
document.getElementById('skipName').addEventListener('click', () => window.agent.openLocalWorkspace());
