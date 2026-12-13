import { requireUser, getProfile, profileKey, getClient, signOut } from './auth.js';
import { isCatalogModerator } from './shared-catalog.js?v=moderation';
import { fillRepairPreferenceFields, readRepairPreferences, repairPreferenceFields, saveRepairPreferences } from './repair-context.js';
const user = await requireUser();
const repairContextForm = document.querySelector('#repair-context-form');
repairContextForm.querySelector('[data-preference-fields]').innerHTML = repairPreferenceFields();
fillRepairPreferenceFields(repairContextForm,readRepairPreferences(user));
repairContextForm.addEventListener('submit',async event => {
  event.preventDefault();
  const button = repairContextForm.querySelector('[type=submit]');
  button.disabled = true;
  try {
    await saveRepairPreferences(user,await getClient(),repairContextForm);
    showMessage('Your repair preferences are saved for future diagnoses.');
  } catch (error) { showMessage(error.message); }
  finally { button.disabled = false; }
});
const profileStorageKey = profileKey();
const defaults = { displayName:'Your workspace', email:'you@example.com', avatar:'', diagnosisStart:'ask', repairTips:true, emailUpdates:false, passwordUpdatedAt:'' };
const message = document.querySelector('#profile-message');
const detailsForm = document.querySelector('#profile-details-form');
const passwordForm = document.querySelector('#profile-password-form');
const preferencesForm = document.querySelector('#profile-preferences-form');
let profile = loadProfile();

function closeProfile() {
  document.body.classList.add('profile-is-closing');
  window.setTimeout(() => { window.location.href = 'workspace.html'; }, 250);
}

function loadProfile() { return { ...defaults, ...getProfile() }; }

function saveProfile() { window.localStorage.setItem(profileStorageKey, JSON.stringify(profile)); }
function initials(name) { return String(name || defaults.displayName).trim().split(/\s+/).slice(0, 2).map(part => part[0]).join('').toUpperCase() || 'Y'; }
function showMessage(text) { if (message) { message.textContent = text; window.clearTimeout(showMessage.timer); showMessage.timer = window.setTimeout(() => { message.textContent = ''; }, 4200); } }

function renderProfile() {
  const name = profile.displayName || defaults.displayName;
  document.querySelectorAll('[data-profile-name]').forEach(element => { element.textContent = name; });
  document.querySelectorAll('[data-profile-email]').forEach(element => { element.textContent = profile.email || defaults.email; });
  document.querySelectorAll('[data-profile-avatar]').forEach(element => {
    element.replaceChildren();
    if (profile.avatar) {
      const image = document.createElement('img'); image.src = profile.avatar; image.alt = `${name} profile photo`; element.append(image);
    } else element.textContent = initials(name);
  });
  const nameInput = document.querySelector('#profile-name-input');
  const emailInput = document.querySelector('#profile-email-input');
  const diagnosisStart = document.querySelector('#diagnosis-start');
  const repairTips = document.querySelector('#repair-tips');
  const emailUpdates = document.querySelector('#email-updates');
  if (nameInput) nameInput.value = profile.displayName;
  if (emailInput) emailInput.value = profile.email;
  if (diagnosisStart) diagnosisStart.value = profile.diagnosisStart;
  if (repairTips) repairTips.checked = Boolean(profile.repairTips);
  if (emailUpdates) emailUpdates.checked = Boolean(profile.emailUpdates);
}

document.querySelector('#avatar-upload')?.addEventListener('change', event => {
  const file = event.target.files?.[0];
  if (!file) return;
  if (!file.type.startsWith('image/')) { showMessage('Please choose an image file.'); return; }
  const reader = new FileReader();
  reader.addEventListener('load', () => { profile.avatar = reader.result; saveProfile(); renderProfile(); showMessage('Profile photo updated on this device.'); });
  reader.readAsDataURL(file);
});

document.querySelector('#remove-avatar')?.addEventListener('click', () => { profile.avatar = ''; saveProfile(); renderProfile(); showMessage('Profile photo removed.'); });

detailsForm?.addEventListener('submit', async event => {
  event.preventDefault();
  const formData = new FormData(detailsForm);
  const displayName = String(formData.get('displayName') || '').trim();
  const email = String(formData.get('email') || '').trim();
  if (!displayName) return showMessage('Enter a username.');
  const button = detailsForm.querySelector('[type=submit]'); button.disabled = true;
  try {
    const client = await getClient();
    const emailChanged = email !== profile.email;
    const { error } = await client.auth.updateUser({ data:{displayName}, ...(emailChanged ? {email} : {}) }, {emailRedirectTo:new URL('profile.html', window.location.href).href});
    if (error) throw error;
    profile = loadProfile(); saveProfile(); renderProfile();
    showMessage(emailChanged ? 'Username saved. Check your email to confirm the address change.' : 'Account details saved.');
  } catch (error) { showMessage(error.message); }
  finally { button.disabled = false; }
});

passwordForm?.addEventListener('submit', async event => {
  event.preventDefault();
  const formData = new FormData(passwordForm);
  const password = String(formData.get('password') || '');
  const confirmation = String(formData.get('confirmPassword') || '');
  if (password.length < 8) return showMessage('Use at least 8 characters for your password.');
  if (password !== confirmation) return showMessage('The passwords do not match yet.');
  const button = passwordForm.querySelector('[type=submit]'); button.disabled = true;
  try {
    const client = await getClient();
    const { error } = await client.auth.updateUser({password});
    if (error) throw error;
    passwordForm.reset(); showMessage('Your password has been updated.');
  } catch (error) { showMessage(error.message); }
  finally { button.disabled = false; }
});

preferencesForm?.addEventListener('submit', event => {
  event.preventDefault();
  profile.diagnosisStart = document.querySelector('#diagnosis-start')?.value || defaults.diagnosisStart;
  profile.repairTips = Boolean(document.querySelector('#repair-tips')?.checked);
  profile.emailUpdates = Boolean(document.querySelector('#email-updates')?.checked);
  saveProfile(); showMessage('Your repair preferences are saved.');
});

document.querySelector('#reset-profile')?.addEventListener('click', () => {
  if (!window.confirm('Reset your local profile details and photo?')) return;
  window.localStorage.removeItem(profileStorageKey);
  profile = loadProfile(); renderProfile(); showMessage('Local preferences and photo reset.');
});

const signOutButton = document.querySelector('#profile-sign-out');
const sessionStatus = document.querySelector('#profile-session-status');
signOutButton.addEventListener('click', async () => {
  signOutButton.disabled = true;
  sessionStatus.textContent = '';
  try {
    await signOut();
  } catch (error) {
    sessionStatus.textContent = error.message;
    signOutButton.disabled = false;
    signOutButton.focus();
  }
});
document.querySelector('#profile-close-button')?.addEventListener('click', closeProfile);
document.addEventListener('keydown', event => { if (event.key === 'Escape') closeProfile(); });
renderProfile();

getClient().then(client => isCatalogModerator(client,user.id)).then(allowed => {
  if (!allowed) return;
  document.querySelector('#profile-role').textContent = 'Moderator';
  document.querySelectorAll('[data-profile-moderator]').forEach(link => { link.hidden = false; });
}).catch(() => {});
