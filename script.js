import { getUser, getProfile } from './auth.js';

const form = document.querySelector('#diagnosis-form');
const input = document.querySelector('#issue-search');
const authLinks = document.querySelectorAll('[data-auth-link]');
const workspaceLinks = document.querySelectorAll('[data-workspace-link]');
async function syncPublicAccount() {
const publicUser = await getUser();
const loggedIn = Boolean(publicUser?.email_confirmed_at);

function loadPublicProfile() {
  return getProfile(publicUser);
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
  link.append(avatar, name);
});

workspaceLinks.forEach(link => {
  link.href = loggedIn ? 'workspace.html' : 'login.html';
  const label = link.querySelector('[data-workspace-label]');
  if (label) label.textContent = loggedIn
    ? (link.classList.contains('show-cta-button') ? 'Enter the repair workspace' : 'Enter workspace')
    : (link.classList.contains('show-cta-button') ? 'Log in to enter the workspace' : 'Log in to start');
});
}
syncPublicAccount();
window.addEventListener('repair:auth', syncPublicAccount);

const revealSelectors = [
  '.site-header > *',
  '.hero > .eyebrow', '.hero > h1', '.hero > .hero-copy', '.hero > .search-box', '.hero > .suggestions', '.hero > .hero-note',
  '.browse-section .section-heading', '.browse-section .category-card', '.browse-section .more-categories',
  '.featured-section .section-heading', '.featured-section .issue-row',
  '.how-section .how-intro', '.how-section .step',
  '.cta-section > *',
  '.show-hero-copy > *', '.show-hero-art', '.show-intro > *', '.show-section-heading', '.show-feature-list article', '.show-cta > *',
  '.site-footer > *'
];
const revealItems = document.querySelectorAll(revealSelectors.join(','));

if (revealItems.length) {
  revealItems.forEach(item => item.classList.add('scroll-reveal'));

  let scrollTicking = false;
  const slideOffsets = new WeakMap();
  const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)');
  const updateScrollMotion = () => {
    const viewportHeight = window.innerHeight;
    const fadeDistance = Math.min(260, viewportHeight * .25);
    const page = document.scrollingElement;
    const fromTop = page?.scrollTop ?? Infinity;
    const fromBottom = page ? page.scrollHeight - page.clientHeight - page.scrollTop : Infinity;

    // Measure before writing styles; visibility follows position in either direction.
    const effects = Array.from(revealItems, item => {
      const rect = item.getBoundingClientRect();
      // Remove the previous slide from the measured position to avoid feedback.
      const previousOffset = reducedMotion?.matches ? 0 : (slideOffsets.get(item) ?? 0);
      const inset = Math.min(64, rect.height / 2);
      const top = Math.max(1 - fromTop / fadeDistance, (rect.bottom - previousOffset - inset) / fadeDistance);
      const bottom = Math.max(1 - fromBottom / fadeDistance, (viewportHeight - rect.top + previousOffset - inset) / fadeDistance);
      const progress = Math.max(0, Math.min(1, top, bottom));
      const opacity = progress * progress * (3 - 2 * progress);
      const offset = (top < bottom ? -36 : 36) * (1 - opacity);
      return {opacity, offset};
    });

    revealItems.forEach((item, index) => {
      const {opacity, offset} = effects[index];
      slideOffsets.set(item, offset);
      item.style.setProperty('--scroll-opacity', opacity.toFixed(3));
      item.style.setProperty('--scroll-slide', `${offset}px`);
    });
    scrollTicking = false;
  };

  const scheduleScrollMotion = () => {
    if (!scrollTicking) {
      window.requestAnimationFrame(updateScrollMotion);
      scrollTicking = true;
    }
  };
  window.addEventListener('scroll', scheduleScrollMotion, { passive:true });
  window.addEventListener('resize', scheduleScrollMotion);
}

document.querySelectorAll('.blueprint-surface').forEach(surface => {
  surface.addEventListener('pointermove', event => {
    if (event.pointerType !== 'mouse' && event.pointerType !== 'pen') return;
    const rect = surface.getBoundingClientRect();
    const x = `${event.clientX - rect.left}px`;
    const y = `${event.clientY - rect.top}px`;
    surface.style.setProperty('--blueprint-x', x);
    surface.style.setProperty('--blueprint-y', y);
    surface.style.setProperty('--blueprint-trail-x', x);
    surface.style.setProperty('--blueprint-trail-y', y);
    surface.classList.add('blueprint-active');
  }, { passive:true });
  const clearGlow = () => surface.classList.remove('blueprint-active');
  surface.addEventListener('pointerleave', clearGlow);
  surface.addEventListener('pointercancel', clearGlow);
});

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
