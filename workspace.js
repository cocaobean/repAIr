import { requireUser, getProfile, signOut } from './auth.js';
await requireUser();

const diagnoseForm = document.querySelector('#workspace-diagnose-form');
const issueInput = document.querySelector('#workspace-issue');
const navigationLinks = document.querySelectorAll('.workspace-nav a');

function workspaceInitials(name) {
  return String(name || 'Your workspace').trim().split(/\s+/).slice(0, 2).map(part => part[0]).join('').toUpperCase() || 'Y';
}

function syncWorkspaceProfile() {
  const profile = getProfile();
  const name = profile.displayName || 'Your workspace';
  document.querySelectorAll('[data-profile-name]').forEach(element => { element.textContent = name; });
  document.querySelectorAll('[data-profile-avatar]').forEach(element => {
    element.replaceChildren();
    if (profile.avatar) {
      const image = document.createElement('img'); image.src = profile.avatar; image.alt = `${name} profile photo`; element.append(image);
    } else element.textContent = workspaceInitials(name);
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

document.querySelector('#logout-button')?.addEventListener('click', async () => {
  try { await signOut(); } catch (error) { window.alert(error.message); }
});
