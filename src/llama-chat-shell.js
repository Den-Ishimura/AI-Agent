const openWorkspaceButton = document.getElementById('openLocalAgent');
const signOutButton = document.getElementById('signOut');
const workspaceStatus = document.getElementById('workspaceStatus');

openWorkspaceButton.addEventListener('click', async () => {
  openWorkspaceButton.disabled = true;
  workspaceStatus.textContent = '';
  try {
    await window.agent.openLocalWorkspace();
  } catch (error) {
    console.error('Could not open the Local Agent workspace:', error);
    workspaceStatus.textContent = error.message || 'Could not open the workspace.';
    openWorkspaceButton.disabled = false;
  }
});

signOutButton.addEventListener('click', async () => {
  signOutButton.disabled = true;
  workspaceStatus.textContent = '';
  try {
    await window.agent.signOut();
  } catch (error) {
    console.error('Could not sign out:', error);
    workspaceStatus.textContent = error.message || 'Could not sign out.';
    signOutButton.disabled = false;
  }
});
