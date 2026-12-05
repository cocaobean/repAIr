import { requireUser, getProfile, signOut, getClient } from './auth.js';
import { setupInventory } from './personal-items.js?v=catalog-picker';
import { isCatalogModerator } from './shared-catalog.js?v=moderation';
const workspaceUser = await requireUser();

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

function syncSavedRepairs() {
  let records;
  try { records = JSON.parse(localStorage.getItem('repairHistory:'+workspaceUser.id) || '[]'); } catch { return; }
  if (!Array.isArray(records) || !records.length) return;
  records = records.filter(record => record && typeof record.id==='string' && typeof record.name==='string');
  if (!records.length) return;
  const list = document.createElement('div'); list.className = 'workspace-saved-repairs';
  for (const record of records) {
    const link = document.createElement('a'); link.className = 'workspace-saved-repair'; link.href = 'diagnosis.html?repair='+encodeURIComponent(record.id);
    const name = document.createElement('strong'); name.textContent = record.name;
    const cause = document.createElement('p'); cause.textContent = record.cause || 'Open your saved repair plan.';
    const status = document.createElement('small'); status.textContent = record.status || 'Saved';
    link.append(name,cause,status); list.append(link);
  }
  document.querySelector('.workspace-empty-state')?.replaceWith(list);
  return records;
}
const savedRepairs = syncSavedRepairs() || [];
if (workspaceUser) {
  setupInventory(getClient(), savedRepairs, workspaceUser.id);
  getClient().then(client => isCatalogModerator(client, workspaceUser.id)).then(allowed => {
    document.querySelector('#catalog-moderation-link').hidden = !allowed;
  }).catch(() => {});
}

diagnoseForm?.addEventListener('submit', event => {
  event.preventDefault();
  const issue = issueInput.value.trim();
  window.location.href = issue ? `diagnosis.html?issue=${encodeURIComponent(issue)}` : 'diagnosis.html';
});

document.querySelector('#logout-button')?.addEventListener('click', async () => {
  try { await signOut(); } catch (error) { window.alert(error.message); }
});
