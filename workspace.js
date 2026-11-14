const isLoggedIn = window.sessionStorage.getItem('repairLoggedIn') === 'true';
if (!isLoggedIn) {
  window.location.replace('login.html?next=workspace.html');
}

const diagnoseForm = document.querySelector('#workspace-diagnose-form');
const issueInput = document.querySelector('#workspace-issue');
const navigationLinks = document.querySelectorAll('.workspace-nav a');

function workspaceInitials(name) {
  return String(name || 'Your workspace').trim().split(/\s+/).slice(0, 2).map(part => part[0]).join('').toUpperCase() || 'Y';
}

function syncWorkspaceProfile() {
  let profile = {};
  try { profile = JSON.parse(window.localStorage.getItem('repairProfile') || '{}'); } catch { profile = {}; }
  const name = profile.displayName || 'Your workspace';
  document.querySelectorAll('[data-profile-name]').forEach(element => { element.textContent = name; });
  document.querySelectorAll('[data-profile-avatar]').forEach(element => {
    if (profile.avatar) element.innerHTML = `<img src="${profile.avatar}" alt="${name} profile photo" />`;
    else element.textContent = workspaceInitials(name);
  });
}

function syncWorkspaceNavigation() {
  const currentHash = window.location.hash || '#home';
  navigationLinks.forEach(link => link.classList.toggle('active', link.getAttribute('href') === currentHash));
}

window.addEventListener('hashchange', syncWorkspaceNavigation);
syncWorkspaceNavigation();
syncWorkspaceProfile();

diagnoseForm?.addEventListener('submit', event => {
  event.preventDefault();
  const issue = issueInput.value.trim();
  window.location.href = issue ? `diagnosis.html?issue=${encodeURIComponent(issue)}` : 'diagnosis.html';
});

document.querySelector('#logout-button')?.addEventListener('click', () => {
  window.sessionStorage.removeItem('repairLoggedIn');
  window.location.href = 'main.html';
});
