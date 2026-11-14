const isLoggedIn = window.sessionStorage.getItem('repairLoggedIn') === 'true';
if (!isLoggedIn) {
  window.location.replace('login.html?next=workspace.html');
}

const diagnoseForm = document.querySelector('#workspace-diagnose-form');
const issueInput = document.querySelector('#workspace-issue');
const navigationLinks = document.querySelectorAll('.workspace-nav a');

function syncWorkspaceNavigation() {
  const currentHash = window.location.hash || '#home';
  navigationLinks.forEach(link => link.classList.toggle('active', link.getAttribute('href') === currentHash));
}

window.addEventListener('hashchange', syncWorkspaceNavigation);
syncWorkspaceNavigation();

diagnoseForm?.addEventListener('submit', event => {
  event.preventDefault();
  const issue = issueInput.value.trim();
  window.location.href = issue ? `diagnosis.html?issue=${encodeURIComponent(issue)}` : 'diagnosis.html';
});

document.querySelector('#logout-button')?.addEventListener('click', () => {
  window.sessionStorage.removeItem('repairLoggedIn');
  window.location.href = 'main.html';
});
