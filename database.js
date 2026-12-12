import { getWorkspaceUser, getClient } from './auth.js?v=guest';
import { readCatalogEntries, readCatalogSubmissions, submitCatalogEntry } from './shared-catalog.js?v=moderation';
const databaseUser = await getWorkspaceUser();

import { repairCatalog as database } from './repair-catalog.js';

function slugify(value) { return value.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''); }
function mergeSharedItems(saved) {
  for (const record of saved) {
    const category = Object.keys(database).find(name => name.toLowerCase() === record.category.toLowerCase()) ?? record.category;
    if (!Object.hasOwn(database, category)) Object.defineProperty(database, category, {
      value:{icon:'＋', description:'Items added to the shared database.', items:{}}, enumerable:true
    });
    const items = database[category].items;
    const key = Object.keys(items).find(key => items[key].custom && items[key].name.toLowerCase() === record.item.toLowerCase())
      ?? `${slugify(record.item)}-${record.id}`;
    items[key] ??= {name:record.item, icon:'＋', description:record.note || 'A shared catalog entry.', models:[], custom:true};
    const model = record.model || 'General item';
    if (!items[key].models.includes(model)) items[key].models.push(model);
  }
}

const params = new URLSearchParams(window.location.search);
const pickingInventory = params.get('pick') === 'inventory';
const categoryName = params.get('category');
const itemKey = params.get('item');
const searchQuery = params.get('search');
const results = document.querySelector('#database-results');
const title = document.querySelector('#database-title');
const kicker = document.querySelector('#database-kicker');
const copy = document.querySelector('#database-copy');
const back = document.querySelector('#database-back');
const searchForm = document.querySelector('#database-search-form');
const searchInput = document.querySelector('#database-search-input');
const specifyForm = document.querySelector('#specify-form');
const specifyStatus = document.querySelector('#specify-status');


const escapeHtml = value => String(value).replace(/[&<>"']/g, character => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[character]));
function card(link, number, icon, name, description) { return `<a class="database-card" href="${link}"><span class="database-card-number">${number}</span><span class="database-card-icon">${icon}</span><strong>${escapeHtml(name)}</strong><small>${escapeHtml(description)}</small><span class="database-card-arrow">↗</span></a>`; }

function renderCategories() { title.textContent='Find any item.'; kicker.textContent='Item database / 01'; copy.textContent='Start with a category. We’ll take you from the thing, to the model, to the right repair path.'; back.classList.remove('visible'); results.innerHTML=`<div class="database-results-heading"><div><p class="eyebrow dark-eyebrow">Browse the database</p><h2>What are you looking for?</h2></div><p>Choose a category to narrow the list to the items and models we know best.</p></div><div class="database-card-grid">${Object.entries(database).map(([name,data],index)=>card(`database.html?category=${encodeURIComponent(name)}`,String(index+1).padStart(2,'0'),data.icon,name,data.description)).join('')}</div>`; }
function renderItems(name) { const data=Object.hasOwn(database,name) ? database[name] : null; if(!data) return renderCategories(); title.textContent=name; kicker.textContent=`Item database / ${name}`; copy.textContent=data.description; back.classList.add('visible'); back.href='database.html'; results.innerHTML=`<div class="database-results-heading"><div><p class="eyebrow dark-eyebrow">Choose an item</p><h2>What is it?</h2></div><p>Select the closest match. The next step is choosing the specific model.</p></div><div class="database-card-grid">${Object.entries(data.items).map(([key,item],index)=>card(`database.html?category=${encodeURIComponent(name)}&item=${encodeURIComponent(key)}`,String(index+1).padStart(2,'0'),item.icon,item.name,item.description)).join('')}</div>`; }
function renderModels(name,key) { const data=Object.hasOwn(database,name) ? database[name] : null; const item=data && Object.hasOwn(data.items,key) ? data.items[key] : null; if(!data||!item) return renderItems(name); title.textContent=item.name; kicker.textContent=`Item database / ${name} / ${item.name}`; copy.textContent=`${item.description} Choose the general type first; add the exact model in Specify your item when you know it.`; back.classList.add('visible'); back.href=`database.html?category=${encodeURIComponent(name)}`; results.innerHTML=`<div class="database-results-heading"><div><p class="eyebrow dark-eyebrow">Item type or model</p><h2>What kind is it?</h2></div><p>Choose the general item term, or use your saved model if you added one.</p></div><div class="database-models">${item.models.map((model,index)=>{const general=!item.custom || model==='General item';return `<article class="database-model-card"><span>0${index+1} / ${general?'ITEM TYPE':'MODEL'}</span><strong>${escapeHtml(model)}</strong><small>Parts, symptoms, and repair steps matched to this ${general?'item type':'model'}.</small><a href="diagnosis.html?issue=${encodeURIComponent(`I need to repair my ${item.name}`)}&category=${encodeURIComponent(name)}&item=${encodeURIComponent(item.name)}&model=${encodeURIComponent(general ? "" : model)}">Diagnose this ${general?'item':'model'} <span>↗</span></a></article>`;}).join('')}</div>`; }
function renderSearch(query) { const normalized=query.toLowerCase(); const matches=[]; Object.entries(database).forEach(([name,data])=>Object.entries(data.items).forEach(([key,item])=>{if(`${name} ${item.name} ${item.description} ${item.models.join(' ')}`.toLowerCase().includes(normalized)) matches.push({name,key,item});})); title.textContent=query?`Results for “${query}”`:'Find any item.'; kicker.textContent='Item database / search'; copy.textContent='Choose an item to continue to its model list.'; back.classList.add('visible'); back.href='database.html'; results.innerHTML=matches.length?`<div class="database-results-heading"><div><p class="eyebrow dark-eyebrow">Search results</p><h2>${matches.length} item${matches.length===1?'':'s'} found.</h2></div></div><div class="database-card-grid">${matches.map((match,index)=>card(`database.html?category=${encodeURIComponent(match.name)}&item=${encodeURIComponent(match.key)}`,String(index+1).padStart(2,'0'),match.item.icon,match.item.name,`${match.name} · ${match.item.description}`)).join('')}</div>`:'<div class="database-empty"><strong>No exact match yet.</strong><p>Try a broader name, or identify this item and submit it for review.</p><a class="underlined-link" href="diagnosis.html?catalog=1&amp;findItem='+encodeURIComponent(query)+'">Find this item</a></div>'; }

function keepInventoryPicker(href) {
  if (!pickingInventory) return href;
  const url = new URL(href,location.href);
  url.searchParams.set('pick','inventory');
  return url.pathname + url.search + url.hash;
}

function renderInventoryChoices() {
  if (!pickingInventory) return;
  document.querySelector('#inventory-picker-banner').hidden = false;
  back.href = keepInventoryPicker(back.href);
  for (const link of results.querySelectorAll('a[href^="database.html"]')) {
    link.href = keepInventoryPicker(link.href);
  }
  for (const link of results.querySelectorAll('.database-model-card a')) {
    const proposed = new URL(link.href).searchParams;
    const label = link.closest('article').querySelector('strong').textContent;
    const model = proposed.get('model') || '';
    const general = label === 'General item';
    const selection = new URLSearchParams({
      fromCatalog:'1',
      category:proposed.get('category') || '',
      item:model || general ? proposed.get('item') : label,
      model
    });
    link.href = 'workspace.html?' + selection + '#my-items';
    link.textContent = 'Add to My Items';
  }
}

searchForm.addEventListener('submit',event=>{
  event.preventDefault();
  const query = searchInput.value.trim();
  location.href = keepInventoryPicker(query ? `database.html?search=${encodeURIComponent(query)}` : 'database.html');
});
function renderDatabase() {
  if (searchQuery) renderSearch(searchQuery);
  else if (categoryName && itemKey) renderModels(categoryName,itemKey);
  else if (categoryName) renderItems(categoryName);
  else renderCategories();
  renderInventoryChoices();
}
async function bootDatabase() {
  renderDatabase();
  const submissions = document.querySelector('#catalog-submissions');
  async function refreshSubmissions() {
    const records = await readCatalogSubmissions(await getClient(), databaseUser.id);
    submissions.replaceChildren();
    for (const record of records) {
      const row = document.createElement('li');
      const label = [record.category,record.item,record.model].filter(Boolean).join(' · ');
      const state = {pending:'Pending review',approved:'Approved',rejected:'Rejected'};
      row.textContent = `${label} (${state[record.review_status]})`;
      submissions.append(row);
    }
    submissions.closest('section').hidden = records.length === 0;
  }
  let entries = [];
  specifyForm.addEventListener('submit', async event => {
    event.preventDefault();
    const modelInput = specifyForm.elements.namedItem('model');
    const model = modelInput.value.trim();
    if (!model) { modelInput.focus(); return; }
    const category = Object.hasOwn(database,categoryName) ? database[categoryName] : null;
    const item = category && Object.hasOwn(category.items,itemKey) ? category.items[itemKey] : null;
    const known = entries.find(entry => entry.model.toLowerCase() === model.toLowerCase()
      && (!item || (entry.item.toLowerCase() === item.name.toLowerCase() && entry.category.toLowerCase() === categoryName.toLowerCase())));
    if (known) {
      location.href = 'database.html?search=' + encodeURIComponent(known.model);
      return;
    }
    if (!item) {
      location.href = 'diagnosis.html?' + new URLSearchParams({catalog:'1',modelLookup:model});
      return;
    }
    const submit = specifyForm.querySelector('[type="submit"]');
    if (databaseUser.isGuest) {
      location.href = 'diagnosis.html?' + new URLSearchParams({catalog:'1',modelLookup:model});
      return;
    }
    submit.disabled = true;
    specifyStatus.textContent = 'Submitting…';
    try {
      await submitCatalogEntry(await getClient(),{category:categoryName,item:item.name,model});
      specifyForm.reset();
      specifyStatus.textContent = 'Submitted for review.';
      await refreshSubmissions().catch(() => {});
    } catch (error) {
      specifyStatus.textContent = error.code === '23505' ? 'This model is already listed or waiting for review.' : 'Could not submit this model. Please try again.';
    } finally {
      submit.disabled = false;
    }
  });
  try {
    entries = await readCatalogEntries(await getClient());
    mergeSharedItems(entries);
    renderDatabase();
  } catch {
    if (!specifyStatus.textContent) specifyStatus.textContent = 'Shared entries could not load. You can still browse the built-in catalog.';
  }
  if (!databaseUser.isGuest) refreshSubmissions().catch(() => {});
}
bootDatabase();
