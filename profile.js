const profileLoggedIn = window.sessionStorage.getItem('repairLoggedIn') === 'true';
if (!profileLoggedIn) window.location.replace('login.html?next=profile.html');

const profileStorageKey = 'repairProfile';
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

function loadProfile() {
  try { return { ...defaults, ...JSON.parse(window.localStorage.getItem(profileStorageKey) || '{}') }; } catch { return { ...defaults }; }
}

function saveProfile() { window.localStorage.setItem(profileStorageKey, JSON.stringify(profile)); }
function initials(name) { return String(name || defaults.displayName).trim().split(/\s+/).slice(0, 2).map(part => part[0]).join('').toUpperCase() || 'Y'; }
function showMessage(text) { if (message) { message.textContent = text; window.clearTimeout(showMessage.timer); showMessage.timer = window.setTimeout(() => { message.textContent = ''; }, 4200); } }

function renderProfile() {
  const name = profile.displayName || defaults.displayName;
  document.querySelectorAll('[data-profile-name]').forEach(element => { element.textContent = name; });
  document.querySelectorAll('[data-profile-email]').forEach(element => { element.textContent = profile.email || defaults.email; });
  document.querySelectorAll('[data-profile-avatar]').forEach(element => {
    if (profile.avatar) element.innerHTML = `<img src="${profile.avatar}" alt="${name} profile photo" />`;
    else element.textContent = initials(name);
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

detailsForm?.addEventListener('submit', event => {
  event.preventDefault();
  const formData = new FormData(detailsForm);
  profile.displayName = String(formData.get('displayName') || '').trim();
  profile.email = String(formData.get('email') || '').trim();
  saveProfile(); renderProfile(); showMessage('Account details saved.');
});

passwordForm?.addEventListener('submit', event => {
  event.preventDefault();
  const formData = new FormData(passwordForm);
  const password = String(formData.get('password') || '');
  const confirmation = String(formData.get('confirmPassword') || '');
  if (password.length < 8) return showMessage('Use at least 8 characters for your password.');
  if (password !== confirmation) return showMessage('The passwords do not match yet.');
  profile.passwordUpdatedAt = new Date().toISOString();
  saveProfile(); passwordForm.reset(); showMessage('Password reset complete for this local demo account.');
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
  profile = { ...defaults }; saveProfile(); renderProfile(); showMessage('Local profile data reset.');
});

document.querySelector('#logout-button')?.addEventListener('click', () => { window.sessionStorage.removeItem('repairLoggedIn'); window.location.href = 'main.html'; });
document.querySelector('#profile-close-button')?.addEventListener('click', closeProfile);
document.addEventListener('keydown', event => { if (event.key === 'Escape') closeProfile(); });
renderProfile();
