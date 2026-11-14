const form = document.querySelector('#diagnosis-form');
const input = document.querySelector('#issue-search');
const authLinks = document.querySelectorAll('[data-auth-link]');
const workspaceLinks = document.querySelectorAll('[data-workspace-link]');
const loggedIn = window.sessionStorage.getItem('repairLoggedIn') === 'true';

function loadPublicProfile() {
  try { return JSON.parse(window.localStorage.getItem('repairProfile') || '{}'); } catch { return {}; }
}

function getInitials(name) {
  return String(name || 'Your workspace').trim().split(/\s+/).slice(0, 2).map(part => part[0]).join('').toUpperCase() || 'Y';
}

authLinks.forEach(link => {
  link.href = loggedIn ? 'profile.html' : 'login.html';
  link.classList.toggle('auth-profile-link', loggedIn);
  link.replaceChildren();
  if (!loggedIn) {
    link.append('Log in');
    const arrow = document.createElement('span');
    arrow.textContent = '↗';
    link.append(arrow);
    return;
  }
  const profile = loadPublicProfile();
  const avatar = document.createElement('span');
  avatar.className = 'auth-profile-avatar';
  if (profile.avatar) {
    const image = document.createElement('img');
    image.src = profile.avatar;
    image.alt = '';
    avatar.append(image);
  } else avatar.textContent = getInitials(profile.displayName);
  const name = document.createElement('span');
  name.className = 'auth-profile-name';
  name.textContent = profile.displayName || 'Your workspace';
  const arrow = document.createElement('span');
  arrow.className = 'auth-profile-arrow';
  arrow.textContent = '↗';
  link.append(avatar, name, arrow);
});

workspaceLinks.forEach(link => {
  link.href = loggedIn ? 'workspace.html' : 'login.html';
  const label = link.querySelector('[data-workspace-label]');
  if (label) label.textContent = loggedIn
    ? (link.classList.contains('show-cta-button') ? 'Enter the repair workspace' : 'Enter workspace')
    : (link.classList.contains('show-cta-button') ? 'Log in to enter the workspace' : 'Log in to start');
});

const revealSelectors = [
  '.hero > .eyebrow', '.hero > h1', '.hero > .hero-copy', '.hero > .search-box', '.hero > .suggestions', '.hero > .hero-note',
  '.browse-section .section-heading', '.browse-section .category-grid', '.browse-section .more-categories',
  '.featured-section .section-heading', '.featured-section .issue-list',
  '.how-section .how-intro', '.how-section .step',
  '.cta-section > *',
  '.show-hero-copy > *', '.show-hero-art', '.show-intro > *', '.show-section-heading', '.show-feature-list article', '.show-cta > *',
  '.site-footer > *'
];
const revealItems = document.querySelectorAll(revealSelectors.join(','));

if ('IntersectionObserver' in window) {
  revealItems.forEach((item, index) => item.style.setProperty('--reveal-delay', `${Math.min(index % 4, 3) * 70}ms`));
  const revealObserver = new IntersectionObserver(entries => {
    entries.forEach(entry => {
      if (entry.isIntersecting) {
        entry.target.classList.add('is-visible');
        revealObserver.unobserve(entry.target);
      }
    });
  }, { rootMargin: '0px 0px -10% 0px', threshold: 0.12 });
  revealItems.forEach(item => { item.classList.add('scroll-reveal'); revealObserver.observe(item); });
} else revealItems.forEach(item => item.classList.add('is-visible'));

function startDiagnosis(value = '') {
  const issue = value.trim();
  window.location.href = issue ? `diagnosis.html?issue=${encodeURIComponent(issue)}` : 'diagnosis.html';
}

form?.addEventListener('submit', event => {
  event.preventDefault();
  startDiagnosis(input.value);
});

document.querySelectorAll('[data-example]').forEach(button => {
  button.addEventListener('click', () => {
    if (input) input.value = button.dataset.example;
    startDiagnosis(button.dataset.example);
  });
});

document.querySelectorAll('[data-start-diagnosis]').forEach(button => {
  button.addEventListener('click', () => startDiagnosis(input?.value || ''));
});

document.querySelectorAll('[data-category]').forEach(button => {
  button.addEventListener('click', event => {
    event.preventDefault();
    window.location.href = `database.html?category=${encodeURIComponent(button.dataset.category)}`;
  });
});
