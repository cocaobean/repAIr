const params = new URLSearchParams(window.location.search);
const initialIssue = params.get('issue') || '';
const initialCategory = params.get('category') || '';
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
let currentStep = 0;
let selected = null;
const history = [];

const steps = [
  { kicker:'Step one · Identify', title:'What are we repairing?', copy:'The exact model matters. Parts and repair steps can change between versions.', options:[['Search the database','I know the brand or model'],['Find it with a photo','Upload a label or photo'],['I’m not sure','We’ll identify it together'],['Browse categories','Show me what’s available']] },
  { kicker:'Step two · Your starting point', title:'How much do you know about the issue?', copy:'No pressure. Choose the path that feels closest and we’ll take it from there.', options:[['I know what’s wrong','I can name the broken part or problem'],['I have a symptom','Something is happening, but I need help'],['I’m not sure','I only know that it isn’t working']] },
  { kicker:'Step three · Narrow it down', title:'What’s happening?', copy:'Pick the closest match. You’ll be able to add a photo or video on the next step.', options:[['It won’t turn on','No lights, sound, or response'],['It works strangely','Intermittent, slow, hot, or noisy'],['Something is damaged','Cracked, torn, loose, or broken'],['It is leaking','Liquid, air, or fluid is escaping'],['Not listed here','Describe it in your own words']] },
  { kicker:'Step four · Your repair plan', title:'Ready to see your options?', copy:'We’ll compare suitable solutions with the tools, parts, time, cost, and ★ difficulty rating up front.', options:[['See recommended solutions','Show me the best next step']] }
];

function render() {
  const step = steps[currentStep];
  const percent = Math.round(((currentStep + 1) / steps.length) * 100);
  kicker.textContent = step.kicker; title.textContent = step.title; copy.textContent = step.copy;
  progressLabel.textContent = `STEP ${String(currentStep + 1).padStart(2,'0')} / 04`; progressPercent.textContent = `${percent}% complete`; mobileProgressBar.style.width = `${percent}%`;
  backButton.hidden = currentStep === 0; continueButton.disabled = !selected;
  continueButton.innerHTML = currentStep === 3 ? 'Build my repair plan <span>↗</span>' : 'Continue <span>↗</span>';
  indicators.forEach((indicator,index) => { indicator.classList.toggle('active',index===currentStep); indicator.classList.toggle('done',index<currentStep); });
  answerGrid.innerHTML = step.options.map((option,index) => `<button class="answer" type="button" data-answer="${option[0]}"><small>0${index+1}</small><strong>${option[0]}</strong><span class="answer-detail">${option[1]}</span></button>`).join('');
  answerGrid.querySelectorAll('.answer').forEach(button => button.addEventListener('click', () => { answerGrid.querySelectorAll('.answer').forEach(item => item.classList.remove('selected')); button.classList.add('selected'); selected = button.dataset.answer; continueButton.disabled = false; }));
  if (initialIssue || initialCategory) { context.hidden = false; context.textContent = initialIssue ? `Starting symptom: “${initialIssue}”` : `Starting category: ${initialCategory}`; }
}

continueButton.addEventListener('click', () => {
  history[currentStep] = selected;
  if (currentStep === 3) { title.textContent='Your repair plan is ready.'; copy.textContent='Next we’ll show the best solution, alternatives when useful, and everything you need before you start.'; kicker.textContent='Diagnosis complete'; answerGrid.innerHTML='<div class="answer selected" style="grid-column:1/-1"><small>REPAIR PLAN</small><strong>Solutions, requirements, and ★ difficulty ratings — all in one clear view.</strong></div>'; continueButton.hidden=true; progressPercent.textContent='Complete'; mobileProgressBar.style.width='100%'; indicators.forEach(indicator=>indicator.classList.add('done')); return; }
  currentStep += 1; selected = history[currentStep] || null; render();
});
backButton.addEventListener('click', () => { if (currentStep > 0) { currentStep -= 1; selected = history[currentStep] || null; render(); } });
render();
