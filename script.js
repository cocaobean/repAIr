const form = document.querySelector('#diagnosis-form');
const input = document.querySelector('#issue-search');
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
    window.location.href = `diagnosis.html?category=${encodeURIComponent(button.dataset.category)}`;
  });
});
