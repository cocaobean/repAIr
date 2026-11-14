const form = document.querySelector('#diagnosis-form');
const input = document.querySelector('#issue-search');
const authLinks = document.querySelectorAll('[data-auth-link]');
const loggedIn = window.sessionStorage.getItem('repairLoggedIn') === 'true';

authLinks.forEach(link => {
  link.href = loggedIn ? 'workspace.html' : 'login.html';
  link.innerHTML = loggedIn ? 'Your profile <span>↗</span>' : 'Log in <span>↗</span>';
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
