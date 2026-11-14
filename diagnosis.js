const loggedIn = window.sessionStorage.getItem('repairLoggedIn') === 'true';
if (!loggedIn) {
  const destination = `diagnosis.html${window.location.search}`;
  window.location.replace(`login.html?next=${encodeURIComponent(destination)}`);
}

const params = new URLSearchParams(window.location.search);
const initialIssue = params.get('issue') || '';
const initialCategory = params.get('category') || '';
const initialItem = params.get('item') || '';
const initialModel = params.get('model') || '';
const answerGrid = document.querySelector('#answer-grid');
const continueButton = document.querySelector('#continue-button');
const backButton = document.querySelector('#back-button');
const title = document.querySelector('#question-title');
const copy = document.querySelector('#question-copy');
const kicker = document.querySelector('#question-kicker');
const progressLabel = document.querySelector('#progress-label');
const progressPercent = document.querySelector('#progress-percent');
const mobileProgressBar = document.querySelector('#mobile-progress-bar');
const context = document.querySelector('#diagnosis-context');
const indicators = document.querySelectorAll('[data-step-indicator]');
let currentStep = initialItem || initialModel ? 1 : 0;
let selected = null;
const history = [];

const steps = [
  { kicker:'Step one · Find the item', title:'What needs fixing?', copy:'Start with the thing itself. Search the shared database, use a photo, or tell us you only know there is an issue.', options:[['Search the database','Find the item and model'],['Find it with a photo','Use a label or photo to identify it'],['I don’t know yet','I only know there’s an issue']] },
  { kicker:'Step two · Locate the issue', title:'Where on the item is the problem?', copy:'Once we know the item, point us to the part or area. If you are not sure, a photo can help us narrow it down.', options:[['I know where','Enter the part or area'],['I don’t know','Use a photo to help locate it']] },
  { kicker:'Step three · Narrow it down', title:'What’s happening?', copy:'Pick the closest match. You’ll be able to add a photo or video on the next step.', options:[['It won’t turn on','No lights, sound, or response'],['It works strangely','Intermittent, slow, hot, or noisy'],['Something is damaged','Cracked, torn, loose, or broken'],['It is leaking','Liquid, air, or fluid is escaping'],['Not listed here','Describe it in your own words']] },
  { kicker:'Step four · Your repair plan', title:'Ready to see your options?', copy:'We’ll compare suitable solutions with the tools, parts, time, cost, and ★ difficulty rating up front.', options:[['See recommended solutions','Show me the best next step']] }
];

function updateContinueState() {
  let disabled = !selected;
  if (currentStep === 0 && selected === 'Find it with a photo') disabled = !document.querySelector('#photo-upload')?.files.length;
  if (currentStep === 1 && selected === 'I know where') disabled = !document.querySelector('#issue-area')?.value.trim();
  if (currentStep === 1 && selected === 'I don’t know') disabled = !document.querySelector('#location-photo')?.files.length;
  continueButton.disabled = disabled;
}

function renderExtraInput() {
  document.querySelector('.diagnosis-extra')?.remove();
  if ((currentStep === 0 && selected === 'Find it with a photo') || (currentStep === 1 && selected === 'I don’t know')) {
    const extra = document.createElement('div');
    extra.className = 'diagnosis-extra';
    const id = currentStep === 0 ? 'photo-upload' : 'location-photo';
    extra.innerHTML = `<label for="${id}">Upload a photo <span>JPG, PNG, or HEIC</span></label><input id="${id}" type="file" accept="image/*"><small>Use a clear photo of the label or the area that may be causing the issue.</small>`;
    answerGrid.insertAdjacentElement('afterend', extra);
    extra.querySelector('input').addEventListener('change', updateContinueState);
  }
  if (currentStep === 1 && selected === 'I know where') {
    const extra = document.createElement('div');
    extra.className = 'diagnosis-extra';
    extra.innerHTML = '<label for="issue-area">Enter the area <span>required</span></label><input id="issue-area" type="text" placeholder="e.g. charging port, left brake, water inlet"><small>A general area is enough. We will narrow down the exact part next.</small>';
    answerGrid.insertAdjacentElement('afterend', extra);
    extra.querySelector('input').addEventListener('input', updateContinueState);
  }
  updateContinueState();
}

function render() {
  const step = steps[currentStep];
  const percent = Math.round(((currentStep + 1) / steps.length) * 100);
  kicker.textContent = step.kicker; title.textContent = step.title; copy.textContent = step.copy;
  progressLabel.textContent = `STEP ${String(currentStep + 1).padStart(2,'0')} / 04`; progressPercent.textContent = `${percent}% complete`; mobileProgressBar.style.width = `${percent}%`;
  backButton.hidden = currentStep === 0; continueButton.disabled = !selected;
  continueButton.innerHTML = currentStep === 3 ? 'Build my repair plan <span>↗</span>' : 'Continue <span>↗</span>';
  indicators.forEach((indicator,index) => { indicator.classList.toggle('active',index===currentStep); indicator.classList.toggle('done',index<currentStep); });
  answerGrid.innerHTML = step.options.map((option,index) => `<button class="answer" type="button" data-answer="${option[0]}"><small>0${index+1}</small><strong>${option[0]}</strong><span class="answer-detail">${option[1]}</span></button>`).join('');
  answerGrid.querySelectorAll('.answer').forEach(button => button.addEventListener('click', () => { answerGrid.querySelectorAll('.answer').forEach(item => item.classList.remove('selected')); button.classList.add('selected'); selected = button.dataset.answer; renderExtraInput(); }));
  if (initialIssue || initialCategory || initialModel) { context.hidden = false; context.textContent = initialModel ? `Selected model: ${initialModel}` : initialIssue ? `Starting symptom: “${initialIssue}”` : `Starting category: ${initialCategory}`; }
  renderExtraInput();
}

continueButton.addEventListener('click', () => {
  history[currentStep] = selected;
  if (currentStep === 0 && selected === 'Search the database') { window.location.href = 'database.html'; return; }
  if (currentStep === 0 && selected === 'I don’t know yet') { currentStep = 2; selected = history[currentStep] || null; render(); return; }
  if (currentStep === 3) { title.textContent='Your repair plan is ready.'; copy.textContent='Next we’ll show the best solution, alternatives when useful, and everything you need before you start.'; kicker.textContent='Diagnosis complete'; answerGrid.innerHTML='<div class="answer selected" style="grid-column:1/-1"><small>REPAIR PLAN</small><strong>Solutions, requirements, and ★ difficulty ratings — all in one clear view.</strong></div>'; continueButton.hidden=true; progressPercent.textContent='Complete'; mobileProgressBar.style.width='100%'; indicators.forEach(indicator=>indicator.classList.add('done')); return; }
  currentStep += 1; selected = history[currentStep] || null; render();
});
backButton.addEventListener('click', () => { if (currentStep > 0) { currentStep -= 1; selected = history[currentStep] || null; render(); } });
render();
