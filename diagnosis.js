import { getWorkspaceUser, getClient } from './auth.js?v=guest';
import { saveGuestItem } from './guest-items.js';
import { readCatalogEntries, submitCatalogEntry } from './shared-catalog.js?v=moderation';
import { builtInTypes, isListedItem } from './catalog-matching.js';
import { repairCatalog } from './repair-catalog.js';
import { readDraft, writeDraft } from './repair-draft.js';
import { diagnosisPreferences, fillRepairPreferenceFields, hasRepairPreferences, itemRepairs, readPersonalItems,
  readRepairHistory, readRepairPreferences, repairPreferenceFields, saveRepairPreferences } from './repair-context.js';

const user = await getWorkspaceUser();
const view = document.querySelector('#flow-view');
const message = document.querySelector('#flow-message');
const saveStatus = document.querySelector('#draft-status');
const params = new URLSearchParams(location.search);
const catalogLookup = params.get('catalog') === '1';
const inventoryLookup = catalogLookup ? params.get('inventory') : null;
const suppliedModel = catalogLookup ? (params.get('modelLookup') || '').trim().slice(0,160) : '';
const catalogDraftKey = user.id + ':catalog:' + (inventoryLookup || (suppliedModel ? 'model:'+suppliedModel : params.get('findItem') || ''));
const lookupExit = inventoryLookup ? 'workspace.html#my-items' : 'database.html';
if (catalogLookup) {
  document.querySelector('.flow-heading h1').textContent = 'Identify an item';
  document.querySelector('.flow-heading .eyebrow').textContent = 'ITEM DATABASE';
  document.querySelector('.flow-heading > p:last-child').textContent = 'Confirm the item type, category, and model if you know it.';
  document.querySelector('.flow-progress').hidden = true;
}
const freshDraft = () => ({version:1,stage:'find',method:'',object:{name:'',category:'',model:''},confirmed:false,evidence:'',notes:'',symptom:'',area:'',hazard:false,photos:[],history:[],identificationHistory:[],result:null,questionAction:'',customAnswer:'',recheck:'',personalItemId:'',usePersonalContext:true,outcome:''});
let draft = freshDraft();
let busy = false;
let saveTimer;
let saveQueue = Promise.resolve();
let catalogCategory = '';
let catalogQuery = '';
let catalogItem = null;
let sharedItems = [];
let personalItems = [];
let personalItemsFailed = false;
let personalQuery = '';
let preferences = readRepairPreferences(user);
let repairHistory = readRepairHistory(user.id);
const personalItemsReady = catalogLookup ? Promise.resolve() : (user.isGuest ? Promise.resolve(null) : getClient())
  .then(client => readPersonalItems(client,user.id))
  .then(items => {personalItems = items;})
  .catch(() => {personalItemsFailed = true;});

function h(value) { return String(value ?? '').replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char])); }
function notice(text, error = false) { message.textContent = text; message.classList.toggle('error',error); }
function persist() {
  clearTimeout(saveTimer);
  const snapshot = structuredClone(draft);
  saveQueue = saveQueue.catch(()=>{}).then(() => writeDraft(catalogLookup ? catalogDraftKey : user.id,snapshot)).then(() => {saveStatus.textContent = 'Draft saved on this device.';}).catch(() => {saveStatus.textContent = 'This browser cannot save the draft. Keep this page open.';});
  return saveQueue;
}
function queueSave() { saveStatus.textContent = 'Saving your draft…'; clearTimeout(saveTimer); saveTimer = setTimeout(persist,300); }
function stageGroup() { return ['find','search','saved-items','identify','confirm'].includes(draft.stage) || (draft.stage === 'question' && draft.questionAction === 'identify') ? 'find' : ['issue','question','recheck'].includes(draft.stage) ? 'issue' : 'solution'; }
function privacy() { return '<p class="privacy-copy">When you choose an AI action, your photos, captions and repair notes, selected preferences, and linked outcomes are sent to OpenAI for analysis. The separate source search uses item type, model, and a general topic. Avoid including personal details. Your draft stays in this browser.</p>'; }
function objectSummary() { return `<div class="object-summary"><strong>${h(draft.object.name)}</strong><p>${h([draft.object.category,draft.object.model].filter(Boolean).join(' · '))}</p></div>`; }
function photoSection(phase) {
  const photos = draft.photos.map((photo,index) => ({...photo,index})).filter(photo=>photo.phase === phase);
  return `<div class="photo-section"><h3>Add photos <small>(optional)</small></h3><p class="helper">Up to four photos across this diagnosis. Show the whole object, its label, or the affected area.</p><div class="photo-actions"><button class="flow-secondary" type="button" data-action="upload" data-phase="${phase}">Upload photos</button><button class="flow-secondary" type="button" data-action="camera" data-phase="${phase}">Take a photo</button></div><input class="file-input" id="photo-upload" type="file" accept="image/*" multiple data-photo-phase="${phase}" /><input class="file-input" id="photo-camera" type="file" accept="image/*" capture="environment" data-photo-phase="${phase}" /><div class="photo-grid">${photos.map(photo=>`<div class="photo-card"><img src="${h(photo.data)}" alt="Repair photo ${photo.index+1}" /><label for="caption-${photo.index}">Caption (optional)</label><input id="caption-${photo.index}" type="text" maxlength="500" value="${h(photo.caption)}" data-caption="${photo.index}" placeholder="What should we look at?" /><button class="text-button" type="button" data-action="remove-photo" data-index="${photo.index}">Remove photo</button></div>`).join('')}</div></div>`;
}
function historyMarkup() { return draft.history.length ? `<details class="answer-history"><summary>What we have checked (${draft.history.length})</summary>${draft.history.map(turn=>`<p><strong>${h(turn.question)}</strong><br />${h(turn.answer)}</p>`).join('')}</details>` : ''; }
function intro(kicker,title,copy) { return `<p class="flow-kicker">${h(kicker)}</p><h2 id="flow-title" tabindex="-1">${h(title)}</h2><p class="flow-copy">${h(copy)}</p>`; }
function renderSavedItems() {
  const query = personalQuery.trim().toLowerCase();
  const matches = personalItems.filter(item => [item.name,item.item,item.model,item.category].join(' ').toLowerCase().includes(query));
  return intro('MY ITEMS','What are you repairing?','Choose a saved item to use its model and any linked repair outcomes.') +
    '<label for="personal-query">Search your items</label><input id="personal-query" type="search" class="catalog-search" value="' + h(personalQuery) + '" />' +
    '<div id="personal-results">' + savedItemResults(matches) + '</div>';
}
function savedItemResults(matches) {
  if (!matches.length) return '<p class="helper">' + (personalItemsFailed ? 'Your items could not load. You can still search the database or describe the item.' : 'No saved items match. Add one in My Items or try another way to identify it.') + '</p>';
  return '<div class="choice-list">' + matches.map(item =>
    '<button type="button" data-action="pick-saved" data-id="' + h(item.id) + '"><strong>' + h(item.name) + '</strong> · ' +
    h([item.item,item.model].filter(Boolean).join(' · ')) + '</button>').join('') + '</div>';
}
function renderFind() {
  return intro('FIND THE OBJECT','What needs fixing?','Pick whichever starting point is easiest. You do not need to know the model.') + '<div class="method-grid"><button class="method-card" data-action="method" data-method="search"><small>SEARCH</small><strong>Find it in the database</strong><span>Browse a category and choose your item. Add a model if you know it.</span></button><button class="method-card" data-action="method" data-method="photo"><small>PHOTO</small><strong>Show us the object</strong><span>Upload or take photos. Add captions to point out useful details.</span></button><button class="method-card" data-action="method" data-method="unknown"><small>NOT SURE</small><strong>I don’t know what’s broken</strong><span>Describe what you have noticed. AI will help work out which object is involved.</span></button>' +
    '<button class="method-card" data-action="method" data-method="saved-items"><small>MY ITEMS</small><strong>Use a saved item</strong><span>Use the saved model and any linked repair outcomes.</span></button></div>';
}
function catalogEntries() {
  return Object.entries(repairCatalog).flatMap(([category,data]) => Object.values(data.items).map(item=>({...item,category}))).concat(sharedItems);
}
function renderSearch() {
  if (catalogItem) return intro('FIND THE OBJECT',catalogItem.name,'Choose a general type, then confirm the object. The exact model is optional.') +
    `<div class="choice-list">${catalogItem.models.map((type,index)=>`<button type="button" data-action="select-type" data-index="${index}">${h(type)}</button>`).join('')}</div><div class="flow-actions"><button type="button" class="flow-secondary" data-action="select-general">Use ${h(catalogItem.name)}</button><button type="button" class="text-button" data-action="catalog-back">Choose another item</button></div>`;
  const query = catalogQuery.toLowerCase();
  const entries = catalogEntries().filter(item=>(!catalogCategory || item.category === catalogCategory) && `${item.category} ${item.name} ${item.description} ${item.models.join(' ')}`.toLowerCase().includes(query));
  return intro('FIND THE OBJECT','Find your object.','Browse by category or search a general name, such as desk lamp or bike.') +
    `<label class="sr-only" for="catalog-query">Search the item database</label><input id="catalog-query" class="catalog-search" type="search" placeholder="Search items or models" value="${h(catalogQuery)}" /><div class="category-filter"><button type="button" data-action="category" data-category="" aria-pressed="${!catalogCategory}">All items</button>${[...new Set(catalogEntries().map(item=>item.category))].map(category=>`<button type="button" data-action="category" data-category="${h(category)}" aria-pressed="${category === catalogCategory}">${h(category)}</button>`).join('')}</div><div id="catalog-list" class="catalog-grid">${catalogCards(entries)}</div><div class="flow-actions"><button type="button" class="text-button" data-action="manual-object">My item is not listed</button></div>`;
}
function catalogCards(entries) { return entries.length ? entries.slice(0,40).map(item=>`<button type="button" class="catalog-card" data-action="catalog-item" data-category="${h(item.category)}" data-name="${h(item.name)}"><small>${h(item.category)}</small><strong>${h(item.name)}</strong><small>${h(item.description)}</small></button>`).join('') : '<p class="flow-copy">No match yet. Try a broader term or specify the item yourself below.</p>'; }
function renderIdentify() {
  const photo = draft.method === 'photo';
  if (catalogLookup) {
    return intro('FIND THE ITEM','What are you adding?','Describe the item or add a photo of it. A photo of the model label can help.') +
      `<form class="flow-form" id="identify-form"><label for="identify-notes">Item description</label><textarea id="identify-notes" data-field="notes" maxlength="4000" placeholder="For example: Google Fiber Wi-Fi router">${h(draft.notes)}</textarea>${photoSection('find')}<div class="flow-actions"><button class="flow-primary" type="submit">Identify with AI</button><button class="text-button" type="button" data-action="catalog-manual">Confirm details manually</button></div></form>${privacy()}`;
  }
  return intro('FIND THE OBJECT',photo?'Show us what needs fixing.':'What have you noticed?',photo?'One photo can be enough. Add more views or a label photo if that helps.':'Describe the problem, where you notice it, and what seems affected. Photos can help too.') +
    `<form class="flow-form" id="identify-form"><label for="identify-notes">${photo?'Anything we should know? (optional)':'Explain the issue'}</label><textarea id="identify-notes" data-field="notes" maxlength="4000" placeholder="For example: there is water under the kitchen counter, but I don’t know where it comes from.">${h(draft.notes)}</textarea>${photoSection('find')}<button class="flow-primary" type="submit">Help identify the object</button></form>${privacy()}`;
}
function renderConfirm() {
  if (catalogLookup) {
    return intro('CONFIRM THE ITEM','Is this the right item?',inventoryLookup
      ? 'Check the details before saving to My Items. If the item or model is new, the shared catalog entry goes to a moderator.'
      : 'Check the details before submitting. New entries appear in the shared catalog after moderator approval.') +
      (draft.evidence ? `<div class="object-summary"><p>${h(draft.evidence)}</p></div>` : '') +
      `<form id="confirm-form" class="flow-form">${inventoryLookup ? `<label for="catalog-personal-name">Personal name (private)</label><input id="catalog-personal-name" data-field="personalName" value="${h(draft.personalName || '')}" maxlength="120" placeholder="For example: Joey’s work desk" />` : ''}<label for="object-name">Item type</label><input id="object-name" data-field="object.name" value="${h(draft.object.name)}" maxlength="160" required /><label for="object-category">Category</label><input id="object-category" data-field="object.category" value="${h(draft.object.category)}" maxlength="100" required /><label for="object-model">Model (optional)</label><input id="object-model" data-field="object.model" value="${h(draft.object.model)}" maxlength="160" /><div class="flow-actions"><button class="flow-primary" type="submit">Confirm and ${inventoryLookup ? 'add item' : 'submit'}</button><button class="text-button" type="button" data-action="catalog-back-identify">Back to identification</button></div></form>`;
  }
  return intro('CONFIRM THE OBJECT','Is this the right object?','Check the general item name. Correct anything that looks wrong before we diagnose it.') +
    (draft.evidence?`<div class="object-summary"><p>${h(draft.evidence)}</p></div>`:'') +
    `<form id="confirm-form" class="flow-form"><label for="object-name">Object or item type</label><input id="object-name" data-field="object.name" value="${h(draft.object.name)}" maxlength="160" placeholder="For example: desk lamp" required /><label for="object-category">Category (optional)</label><input id="object-category" data-field="object.category" value="${h(draft.object.category)}" maxlength="100" placeholder="For example: Home" /><label for="object-model">Model (optional)</label><input id="object-model" data-field="object.model" value="${h(draft.object.model)}" maxlength="160" placeholder="Add only if you know it" /><div class="flow-actions"><button class="flow-primary" type="submit">Yes, diagnose this object</button><button class="text-button" type="button" data-action="change-object">Find a different object</button></div></form>`;
}
async function saveCatalogLookup() {
  const item = draft.object.name.trim();
  const category = draft.object.category.trim();
  const model = draft.object.model.trim();
  if (!item || !category) return notice('Enter an item type and category.',true);
  busy = true;
  notice('Saving the confirmed item…');
  render();
  try {
    const client = await getClient();
    const entry = {category,item,model};
    const published = await readCatalogEntries(client);
    const listed = isListedItem(entry,[...builtInTypes,...published]);
    if (user.isGuest && !inventoryLookup && !listed) {
      notice('Sign in to submit a new entry to the shared catalog. Your draft stays in this browser.',true);
      return;
    }
    let alreadySubmitted = false;
    if (!listed && !user.isGuest) {
      try { await submitCatalogEntry(client,entry); }
      catch (error) {
        if (error.code !== '23505') throw error;
        alreadySubmitted = true;
      }
    }
    if (inventoryLookup) {
      const name = draft.personalName?.trim() || item.slice(0,120);
      if (user.isGuest) saveGuestItem({...entry,name});
      else {
        const {error} = await client.from('repair_personal_items').insert({...entry,name});
        if (error) throw error;
      }
    }
    draft.catalogOutcome = user.isGuest && !listed ? 'Saved on this device. Sign in to submit it to the shared catalog.'
      : listed ? 'This item is already in the shared catalog.'
      : alreadySubmitted ? 'A matching entry has already been submitted.'
      : 'This entry is pending moderator approval.';
    draft.stage = 'catalog-done';
    await persist();
    notice('');
  } catch {
    notice('Could not finish adding the item. Your details are still here. Please retry.',true);
  } finally {
    busy = false;
    render();
  }
}

function renderCatalogDone() {
  const repairUrl = 'diagnosis.html?' + new URLSearchParams({item:draft.object.name,category:draft.object.category,model:draft.object.model});
  return intro('ITEM CONFIRMED',inventoryLookup ? 'Added to My Items' : 'Catalog entry checked',draft.catalogOutcome) +
    `<div class="flow-actions"><a class="flow-primary" href="${lookupExit}">${inventoryLookup ? 'Back to My Items' : 'Back to the database'}</a><a class="flow-secondary" href="${h(repairUrl)}">Diagnose this item</a></div>`;
}
function currentSavedItem() {
  const item = personalItems.find(item => String(item.id) === String(draft.personalItemId));
  return item && item.item === draft.object.name && (item.model || '') === draft.object.model && (item.category || '') === draft.object.category ? item : null;
}
function chooseSavedItem(item) {
  draft.personalItemId = String(item.id);
  draft.method = 'saved-items';
  draft.object = {name:item.item, category:item.category || '', model:item.model || ''};
  draft.evidence = 'Selected from My Items.';
  draft.confirmed = false;
  draft.result = null;
  draft.history = [];
}
function preferencesEditor() {
  return '<details class="plan-section repair-context-editor"><summary>Edit repair preferences</summary><p class="helper">Set a repair spending limit and preferences for tools, time, and experience. These help tailor the diagnosis. Use a repair budget only.</p>' +
    '<form id="diagnosis-preferences" class="flow-form">' + repairPreferenceFields() +
    '<button class="flow-secondary" type="submit">Save repair preferences</button></form></details>';
}
function renderIssue() {
  const saved = currentSavedItem();
  const count = saved ? Math.min(3,itemRepairs(saved,personalItems,repairHistory).length) : 0;
  const context = (saved || hasRepairPreferences(preferences)) ?
    '<label class="check-row"><input type="checkbox" data-field="usePersonalContext" ' + (draft.usePersonalContext ? 'checked' : '') +
    ' /><span>Use my repair preferences and any linked repair outcomes' + (count ? ' (' + count + ' saved)' : '') + '</span></label>' : '';
  return intro('FIND THE ISSUE','What’s happening to it?','Tell us the symptoms. If you know the affected part, add it; otherwise leave it blank.') + objectSummary() +
    `<form id="issue-form" class="flow-form"><label for="symptom">Describe the issue</label><textarea id="symptom" data-field="symptom" maxlength="4000" placeholder="What happens, when did it start, and what have you already tried?">${h(draft.symptom)}</textarea><label for="issue-area">Where on the object? (optional)</label><input id="issue-area" data-field="area" maxlength="300" value="${h(draft.area)}" placeholder="For example: charging port, left brake—or leave blank" />${photoSection('issue')}<label class="check-row"><input type="checkbox" data-field="hazard" ${draft.hazard?'checked':''} /><span>There is smoke, a gas smell, a swollen or leaking battery, exposed live wiring, or another immediate hazard.</span></label>${context}<button class="flow-primary" type="submit">Find the issue with AI</button></form>${preferencesEditor()}${historyMarkup()}${privacy()}`;
}
function renderQuestion() {
  const result = draft.result;
  return intro(draft.questionAction === 'identify'?'FIND THE OBJECT':'FIND THE ISSUE',result.question.text,result.question.why || result.summary) +
    (draft.confirmed?objectSummary():'') +
    `<div class="choice-list">${result.question.options.map(option=>`<button type="button" data-action="answer" data-answer="${h(option)}">${h(option)}</button>`).join('')}</div><form id="answer-form" class="flow-form"><label for="custom-answer">Or describe your answer</label><textarea id="custom-answer" data-field="customAnswer" maxlength="1200" placeholder="Not sure, unable to check, or something else?">${h(draft.customAnswer)}</textarea><button class="flow-primary" type="submit">Continue</button></form>${historyMarkup()}`;
}
function list(items) { return items.length?`<ul>${items.map(item=>`<li>${h(item)}</li>`).join('')}</ul>`:'<p>No specific items identified yet.</p>'; }
function renderResearch(research) {
  if (!research) return '';
  if (!research.checks?.length) return '<section class="plan-section"><h3>Source check</h3><p>We couldn’t verify outside sources for this plan. Treat the advice as general guidance.</p></section>';
  const labels = {corroborated:'Three or more cited publishers agree',conflict:'Sources disagree',limited:'Limited supporting evidence'};
  return '<section class="plan-section"><h3>Source check</h3><ul>' + research.checks.map(check =>
    '<li><strong>' + h(labels[check.status] || labels.limited) + '</strong><br />' + h(check.text) +
    '<br />' + check.sources.filter(source => typeof source.url === 'string' && source.url.startsWith('https://')).map(source =>
      '<a href="' + h(source.url) + '" target="_blank" rel="noopener noreferrer">' + h(source.title || 'Open source') + '</a>' + (source.note ? ' (' + h(source.note) + ')' : '')
    ).join(' · ') + '</li>'
  ).join('') + '</ul></section>';
}
function renderSolution() {
  const result = draft.result;
  const plan = result.plan;
  const unsafe = result.status === 'unsafe' || result.safety.stop;
  return intro('YOUR SOLUTION',unsafe?'Pause here. Safety first.':'Here’s the likely repair path.',result.summary) + (draft.object.name?objectSummary():'') +
    (unsafe?`<div class="safety-warning"><strong>Stop troubleshooting</strong><p>${h(result.safety.reason)}</p></div>`:'') +
    `<section class="plan-section"><h3>Likely cause</h3><p>${h(plan.cause)}</p><p class="helper">${h(plan.uncertainty)}</p></section><dl class="plan-grid"><div class="plan-fact"><dt>Difficulty</dt><dd>${h(plan.difficulty)}</dd></div><div class="plan-fact"><dt>Estimated time</dt><dd>${h(plan.estimatedTime)}</dd></div><div class="plan-fact"><dt>Estimated cost</dt><dd>${h(plan.estimatedCost)}</dd></div></dl>` +
    (!unsafe?`<section class="plan-section"><h3>Tools</h3>${list(plan.tools)}<h3>Parts</h3>${list(plan.parts)}</section>`:'') +
    (!unsafe && plan.steps.length?`<section class="plan-section"><h3>Steps to try</h3><ol>${plan.steps.map(step=>`<li><strong>${h(step.title)}</strong><br />${h(step.instruction)}</li>`).join('')}</ol></section>`:'') +
    (!unsafe ? renderResearch(result.research) : '') +
    `<section class="plan-section"><h3>How to verify the result</h3><p>${h(plan.verification)}</p></section>` +
    (plan.alternatives.length?`<section class="plan-section"><h3>Other options</h3>${list(plan.alternatives)}</section>`:'') +
    (!unsafe && draft.personalItemId ? '<div class="flow-form"><label for="repair-outcome">What worked? (optional)</label><textarea id="repair-outcome" data-field="outcome" maxlength="400" placeholder="A short note for the next time you repair this item.">' + h(draft.outcome) + '</textarea></div>' : '') +
    `<div class="flow-actions"><button type="button" class="flow-secondary" data-action="save-plan">Save repair plan</button>${!unsafe?'<button type="button" class="flow-primary" data-action="fixed">It’s fixed</button><button type="button" class="text-button" data-action="not-fixed">That didn’t fix it</button>':''}</div><p class="helper">AI guidance can be wrong. Check the manufacturer’s instructions before any repair; stop if a step does not match your item.</p>${historyMarkup()}`;
}
function render() {
  const group = stageGroup();
  const stages = ['find','issue','solution'];
  document.querySelectorAll('[data-stage]').forEach(element => {
    if (element.dataset.stage === group) element.setAttribute('aria-current','step'); else element.removeAttribute('aria-current');
    element.classList.toggle('stage-done',stages.indexOf(element.dataset.stage)<stages.indexOf(group));
  });
  document.querySelector('#flow-back').hidden = ['find','done','catalog-done'].includes(draft.stage) || (catalogLookup && draft.stage === 'identify');
  document.querySelector('#start-over').hidden = catalogLookup;
  const renderers = {find:renderFind,search:renderSearch,'saved-items':renderSavedItems,identify:renderIdentify,confirm:renderConfirm,issue:renderIssue,question:renderQuestion,solution:renderSolution,'catalog-done':renderCatalogDone,
    recheck:()=>intro('FIND THE ISSUE','What happened after the repair?','Describe what changed or stayed the same. We’ll use your previous checks instead of starting again.')+`<form id="recheck-form" class="flow-form"><label for="recheck">What did you observe?</label><textarea id="recheck" data-field="recheck" maxlength="1200" required>${h(draft.recheck)}</textarea><button type="submit" class="flow-primary">Reassess the issue</button></form>`,
    done:()=>intro('REPAIR SAVED','Back to working.','Your repair and item details are saved in this browser.')+'<div class="flow-actions"><a class="flow-primary" href="workspace.html#my-repairs">View my repairs</a><button class="flow-secondary" type="button" data-action="start-new">Repair something else</button></div>'
  };
  if (!renderers[draft.stage] || (['question','solution'].includes(draft.stage) && !draft.result)) draft.stage = 'find';
  view.innerHTML = renderers[draft.stage]();
  const preferenceForm = view.querySelector('#diagnosis-preferences');
  if (preferenceForm) fillRepairPreferenceFields(preferenceForm,preferences);
  view.setAttribute('aria-busy',String(busy));
  view.querySelectorAll('button,input,textarea').forEach(control=>{control.disabled = busy;});
  if (busy && !message.textContent) view.insertAdjacentHTML('afterbegin','<p class="flow-message" role="status">Working on your request…</p>');
}
async function go(stage) { notice(''); draft.stage = stage; render(); await persist(); document.querySelector('#flow-title')?.focus({preventScroll:true}); }
async function askAI(action) {
  if (busy) return false;
  busy = true; notice(''); render(); await persist();
  try {
    const headers = {'Content-Type':'application/json'};
    if (!user.isGuest) {
      const client = await getClient();
      const {data:{session},error} = await client.auth.getSession();
      if (error || !session) throw new Error('Your session has expired. Please sign in again.');
      headers.Authorization = `Bearer ${session.access_token}`;
    }
    const saved = currentSavedItem();
    const personal = action === 'diagnose' && draft.usePersonalContext;
    const priorRepairs = personal && saved ? itemRepairs(saved,personalItems,repairHistory).slice(0,3)
      .map(record => ({status:record.status,cause:String(record.cause || '').slice(0,400),outcome:String(record.outcome || '').slice(0,400)})) : undefined;
    const response = await fetch('/api/diagnose',{method:'POST',headers,body:JSON.stringify({
      research:action === 'diagnose',preferences:personal ? diagnosisPreferences(preferences) : undefined,priorRepairs,action,object:draft.object,notes:draft.notes,symptom:draft.symptom,area:draft.area,hazard:draft.hazard,photos:draft.photos.map(({data,caption})=>({data,caption})),history:action==='identify'?draft.identificationHistory:draft.history}),signal:AbortSignal.timeout(65000)});
    let body;
    try { body = await response.json(); } catch { throw new Error('AI could not be reached. Please try again shortly.'); }
    if (!response.ok) throw new Error(body.error || 'AI could not complete this request.');
    draft.result = body.result;
    if (body.result.status === 'identified') {
      draft.object = {name:body.result.object.name,category:body.result.object.category,model:suppliedModel || body.result.object.model};
      draft.evidence = `${body.result.object.evidence} Confidence: ${body.result.object.confidence}.`;
      draft.confirmed = false; draft.stage = 'confirm';
    } else if (body.result.status === 'question') {
      draft.questionAction = action; draft.customAnswer = ''; draft.stage = 'question';
    } else draft.stage = 'solution';
    await persist();
    return true;
  } catch (error) {
    notice(error.name === 'TimeoutError' ? 'The AI took too long. Your details are still here. Try again shortly.' : error.message,true);
    return false;
  } finally { busy = false; render(); }
}
async function answer(value) {
  if (!value.trim()) return notice('Choose an answer or describe what you know.',true);
  const history = draft.questionAction === 'identify'?draft.identificationHistory:draft.history;
  if (history.length >= 12) return notice('We have reached the limit for this diagnosis. Save your observations and arrange an inspection if the cause is still unclear.',true);
  history.push({question:draft.result.question.text,answer:value.trim()});
  if (!await askAI(draft.questionAction)) { history.pop(); await persist(); render(); }
}
async function compressPhoto(file) {
  if (file.size > 15000000 || !file.type.startsWith('image/')) throw new Error('Choose an image under 15 MB.');
  let image;
  try { image = await createImageBitmap(file); } catch { throw new Error('This image format cannot be opened. Try a JPG, PNG, or WebP photo.'); }
  const scale = Math.min(1,1280/image.width,1280/image.height);
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1,Math.round(image.width*scale)); canvas.height = Math.max(1,Math.round(image.height*scale));
  const context = canvas.getContext('2d'); context.fillStyle = '#fff'; context.fillRect(0,0,canvas.width,canvas.height); context.drawImage(image,0,0,canvas.width,canvas.height); image.close();
  let data = canvas.toDataURL('image/jpeg',.78);
  if (data.length > 700000) data = canvas.toDataURL('image/jpeg',.5);
  if (data.length > 700000) throw new Error('That image is still too large. Try a closer, simpler photo.');
  return {data,caption:''};
}
async function saveRepair(fixed = false) {
  const id = draft.savedRepairId || crypto.randomUUID();
  const record = {id,itemId:currentSavedItem()?.id || '',name:draft.object.name || 'Repair assessment',model:draft.object.model,cause:draft.result.plan.cause,outcome:fixed ? draft.outcome.trim() : '',status:fixed?'Fixed':'Plan saved',updatedAt:new Date().toISOString()};
  await writeDraft(user.id+':repair:'+id,{...structuredClone(draft),stage:'solution',savedRepairId:id});
  const records = [record,...readRepairHistory(user.id).filter(item=>item.id !== id)].slice(0,30);
  localStorage.setItem('repairHistory:'+user.id,JSON.stringify(records));
  repairHistory = records;
  draft.savedRepairId = id;
  if (fixed) await go('done'); else { await persist(); notice('Repair plan saved on this device. Find it in My repairs.'); }
}
async function startNew() {
  if (!window.confirm('Start a new diagnosis? Your current draft will be replaced. Saved repair plans are kept.')) return;
  draft = freshDraft(); catalogItem = null; history.replaceState(null,'','diagnosis.html'); await go('find');
}
view.addEventListener('input', event => {
  const field = event.target.dataset.field;
  const caption = event.target.dataset.caption;
  if (caption != null && draft.photos[caption]) { draft.photos[caption].caption = event.target.value; queueSave(); return; }
  if (field) {
    const value = event.target.type === 'checkbox'?event.target.checked:event.target.value;
    if (field.startsWith('object.')) draft.object[field.split('.')[1]] = value; else draft[field] = value;
    if (['symptom','area','hazard'].includes(field)) { draft.history=[]; draft.result=null; }
    queueSave();
  }
  if (event.target.id === 'personal-query') {
    personalQuery = event.target.value;
    const query = personalQuery.trim().toLowerCase();
    const matches = personalItems.filter(item => [item.name,item.item,item.model,item.category].join(' ').toLowerCase().includes(query));
    document.querySelector('#personal-results').innerHTML = savedItemResults(matches);
  }
  if (event.target.id === 'catalog-query') {
    catalogQuery = event.target.value;
    const query = catalogQuery.toLowerCase();
    const entries = catalogEntries().filter(item=>(!catalogCategory||item.category===catalogCategory)&&`${item.category} ${item.name} ${item.description} ${item.models.join(' ')}`.toLowerCase().includes(query));
    document.querySelector('#catalog-list').innerHTML = catalogCards(entries);
  }
});
view.addEventListener('change',async event => {
  if (!event.target.matches('input[type=file]')) return;
  if (busy) return;
  const files = Array.from(event.target.files || []);
  if (files.length + draft.photos.length > 4) return notice('Use up to four photos total. Remove one before adding another.',true);
  busy=true; const phase=event.target.dataset.photoPhase; render();
  try { for (const file of files) draft.photos.push({...await compressPhoto(file),phase}); await persist(); notice('Photos added. You can add a caption to each one.'); }
  catch(error) { notice(error.message,true); }
  finally { busy=false; render(); }
});
view.addEventListener('submit',async event => {
  event.preventDefault();
  if (busy) return;
  if (event.target.id === 'diagnosis-preferences') {
    const form = event.target;
    const button = form.querySelector('[type=submit]');
    button.disabled = true;
    try {
      preferences = await saveRepairPreferences(user,user.isGuest ? null : await getClient(),form);
      render();
      view.querySelector('.repair-context-editor').open = true;
      notice('Repair preferences saved.');
    } catch (error) { notice('Could not save preferences: ' + error.message,true); }
    finally { button.disabled = false; }
    return;
  }
  if (event.target.id === 'identify-form') {
    if (!draft.notes.trim()&&!draft.photos.length) return notice('Add a photo or explain what you have noticed.',true);
    if (!draft.symptom && draft.method === 'unknown') draft.symptom=draft.notes;
    await askAI('identify');
  }
  if (event.target.id === 'confirm-form') {
    if (catalogLookup) return saveCatalogLookup();
    draft.object.name=draft.object.name.trim(); if(!draft.object.name) return; draft.confirmed=true; draft.result=null; draft.history=[]; await go('issue');
  }
  if (event.target.id === 'issue-form') { if(!draft.symptom.trim()&&!draft.photos.length&&!draft.hazard) return notice('Describe the symptom or add a photo.',true); await askAI('diagnose'); }
  if (event.target.id === 'answer-form') await answer(draft.customAnswer);
  if (event.target.id === 'recheck-form') {
    if(!draft.recheck.trim()) return notice('Describe what happened after the repair.',true);
    if(draft.history.length >= 12) return notice('This diagnosis has reached its follow-up limit. Please arrange an inspection.',true);
    draft.history.push({question:'The suggested repair did not solve it. Previous plan: '+draft.result.plan.cause.slice(0,700),answer:draft.recheck});
    if (!await askAI('diagnose')) {draft.history.pop();await persist();}
  }
});
view.addEventListener('click',async event => {
  const button = event.target.closest('[data-action]');
  if (!button || busy) return;
  try {
    const action = button.dataset.action;
    if (action==='catalog-manual') { draft.evidence=''; await go('confirm'); }
    if (action==='catalog-back-identify') await go('identify');
    if (action==='method') {
      draft.method=button.dataset.method;
      draft.personalItemId='';
      catalogItem=null;
      if (draft.method==='saved-items') await personalItemsReady;
      await go(['search','saved-items'].includes(draft.method)?draft.method:'identify');
    }
    if (action==='pick-saved') {
      const item = personalItems.find(item => String(item.id) === button.dataset.id);
      if (item) {chooseSavedItem(item);await go('confirm');}
    }
    if (action==='category') {catalogCategory=button.dataset.category;render();}
    if (action==='catalog-item') {catalogItem=catalogEntries().find(item=>item.category===button.dataset.category&&item.name===button.dataset.name);render();}
    if (action==='catalog-back') {catalogItem=null;render();}
    if (action==='select-type'||action==='select-general') {
      const selection = action==='select-type' ? catalogItem.models[Number(button.dataset.index)] : '';
      draft.object = {name:catalogItem.shared ? catalogItem.name : selection || catalogItem.name,
        category:catalogItem.category, model:catalogItem.shared ? selection : ''};
      draft.evidence='Selected from the item database.';
      await go('confirm');
    }
    if (action==='manual-object') {draft.object={name:catalogQuery.trim(),category:catalogCategory,model:''};draft.evidence='You can specify the item even if it is not listed yet.';await go('confirm');}
    if (action==='change-object') {draft.confirmed=false;draft.result=null;draft.history=[];await go('find');}
    if (action==='upload') document.querySelector('#photo-upload').click();
    if (action==='camera') document.querySelector('#photo-camera').click();
    if (action==='remove-photo') {draft.photos.splice(Number(button.dataset.index),1);await persist();render();}
    if (action==='answer') await answer(button.dataset.answer);
    if (action==='save-plan') await saveRepair();
    if (action==='fixed') await saveRepair(true);
    if (action==='not-fixed') {draft.recheck='';await go('recheck');}
    if (action==='start-new') await startNew();
  } catch(error) { notice('Could not complete that action: '+error.message,true); }
});
document.querySelector('#start-over').addEventListener('click',()=>{if(!busy) startNew();});
document.querySelector('#flow-back').addEventListener('click',async () => {
  if(busy) return;
  const previous={search:'find','saved-items':'find',identify:'find',confirm:['search','saved-items'].includes(draft.method)?draft.method:'identify',issue:'confirm',question:draft.questionAction==='identify'?'identify':'issue',solution:draft.confirmed?'issue':'identify',recheck:'solution'};
  await go(previous[draft.stage] || 'find');
});
document.querySelector('#save-exit').addEventListener('click',async event => {event.preventDefault();await persist();location.href=catalogLookup ? lookupExit : 'workspace.html';});
try {
  const archived = params.get('repair');
  const saved = await readDraft(catalogLookup ? catalogDraftKey : archived?user.id+':repair:'+archived:user.id);
  if(saved?.version===1) draft={...freshDraft(),...saved};
} catch { saveStatus.textContent='Draft saving is unavailable in this browser.'; }
if (catalogLookup && !draft.method) {
  let description = suppliedModel ? 'Model: '+suppliedModel : params.get('findItem') || '';
  if (inventoryLookup) {
    try { description = sessionStorage.getItem('repair-item-lookup:'+user.id+':'+inventoryLookup) || ''; }
    catch { description = ''; }
  }
  draft.notes = description.slice(0,4000);
  draft.object.model = suppliedModel;
  draft.personalName = inventoryLookup ? description.slice(0,120) : '';
  draft.method = 'catalog';
  draft.stage = 'identify';
}
if (!catalogLookup && !params.has('repair') && params.get('start') === 'photo' && draft.sourceSelection !== location.search) {
  draft = {...freshDraft(),method:'photo',stage:'identify',sourceSelection:location.search};
  await persist();
}
const savedItemId = params.get('savedItem');
if (!catalogLookup && (savedItemId || draft.personalItemId || draft.stage === 'saved-items')) {
  await personalItemsReady;
  if (savedItemId && draft.sourceSelection !== location.search) {
    const item = personalItems.find(item => String(item.id) === savedItemId);
    if (item) {
      draft = freshDraft();
      chooseSavedItem(item);
      draft.stage = 'confirm';
      draft.sourceSelection = location.search;
      await persist();
    } else notice('That saved item could not be opened. You can still identify it another way.',true);
  }
}
const selection=params.get('item');
if (selection && draft.sourceSelection !== location.search) {
  draft.object={name:selection,category:params.get('category')||'',model:params.get('model')||''};
  draft.personalItemId='';draft.method='search';draft.stage='confirm';draft.confirmed=false;draft.result=null;draft.history=[];draft.sourceSelection=location.search;
}
const incomingIssue=params.get('issue');
if(incomingIssue && !incomingIssue.startsWith('I need to repair my ') && draft.sourceIssue !== incomingIssue) {
  if (!selection) draft=freshDraft();
  draft.symptom=incomingIssue;draft.notes=incomingIssue;draft.sourceIssue=incomingIssue;
  if(!selection){draft.stage='find';draft.confirmed=false;draft.result=null;draft.history=[];}
}
render();
try {
  const records = await readCatalogEntries(await getClient());
  sharedItems = records.map(record => ({
    name:record.item, category:record.category, description:record.note || 'Shared database item',
    models:record.model ? [record.model] : [], shared:true
  }));
} catch { /* The built-in catalog is still available. */ }
