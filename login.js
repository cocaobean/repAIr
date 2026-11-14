const loginForm = document.querySelector('#login-form');
const requestedDestination = new URLSearchParams(window.location.search).get('next') || 'workspace.html';
const destination = requestedDestination.startsWith('diagnosis.html') || requestedDestination === 'workspace.html' ? requestedDestination : 'workspace.html';

loginForm?.addEventListener('submit', event => {
  event.preventDefault();
  window.sessionStorage.setItem('repairLoggedIn', 'true');
  window.location.href = destination;
});
