import { requireUser } from './auth.js';
await requireUser();

import { repairCatalog as database } from './repair-catalog.js';

function slugify(value) { return value.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''); }
function mergeSharedItems(saved) {
  saved.forEach(record => {
    const category = record.category || 'Other';
    if (!database[category]) database[category] = { icon:'＋', description:'Items added to the shared database.', items:{} };
    const key = `${slugify(record.item)}-${record.id || 'custom'}`;
    database[category].items[key] = { name:record.item, icon:'＋', description:record.note || 'A shared item added to the database.', models:[record.model || 'General item'], custom:true };
  });
}
async function loadSharedItems() {
  try { const response = await fetch('/api/items', { cache:'no-store' }); if (response.ok) mergeSharedItems(await response.json()); } catch { /* Built-in entries remain available if the server is offline. */ }
}

const params = new URLSearchParams(window.location.search);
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


function card(link, number, icon, name, description, featured = false) { return `<a class="database-card${featured ? ' database-card-featured' : ''}" href="${link}"><span class="database-card-number">${number}</span><span class="database-card-icon">${icon}</span><strong>${name}</strong><small>${description}</small><span class="database-card-arrow">↗</span></a>`; }

function renderCategories() { title.textContent='Find any item.'; kicker.textContent='Item database / 01'; copy.textContent='Start with a category. We’ll take you from the thing, to the model, to the right repair path.'; back.classList.remove('visible'); results.innerHTML=`<div class="database-results-heading"><div><p class="eyebrow dark-eyebrow">Browse the database</p><h2>What are you looking for?</h2></div><p>Choose a category to narrow the list to the items and models we know best.</p></div><div class="database-card-grid">${Object.entries(database).map(([name,data],index)=>card(`database.html?category=${encodeURIComponent(name)}`,String(index+1).padStart(2,'0'),data.icon,name,data.description,index===0)).join('')}</div>`; }
function renderItems(name) { const data=database[name]; if(!data) return renderCategories(); title.textContent=name; kicker.textContent=`Item database / ${name}`; copy.textContent=data.description; back.classList.add('visible'); back.href='database.html'; results.innerHTML=`<div class="database-results-heading"><div><p class="eyebrow dark-eyebrow">Choose an item</p><h2>What is it?</h2></div><p>Select the closest match. The next step is choosing the specific model.</p></div><div class="database-card-grid">${Object.entries(data.items).map(([key,item],index)=>card(`database.html?category=${encodeURIComponent(name)}&item=${encodeURIComponent(key)}`,String(index+1).padStart(2,'0'),item.icon,item.name,item.description,index===0)).join('')}</div>`; }
function renderModels(name,key) { const data=database[name]; const item=data?.items[key]; if(!data||!item) return renderItems(name); title.textContent=item.name; kicker.textContent=`Item database / ${name} / ${item.name}`; copy.textContent=`${item.description} Choose the general type first; add the exact model in Specify your item when you know it.`; back.classList.add('visible'); back.href=`database.html?category=${encodeURIComponent(name)}`; results.innerHTML=`<div class="database-results-heading"><div><p class="eyebrow dark-eyebrow">Item type or model</p><h2>What kind is it?</h2></div><p>Choose the general item term, or use your saved model if you added one.</p></div><div class="database-models">${item.models.map((model,index)=>{const general=!item.custom || model==='General item';return `<article class="database-model-card"><span>0${index+1} / ${general?'ITEM TYPE':'MODEL'}</span><strong>${model}</strong><small>Parts, symptoms, and repair steps matched to this ${general?'item type':'model'}.</small><a href="diagnosis.html?issue=${encodeURIComponent(`I need to repair my ${item.name}`)}&category=${encodeURIComponent(name)}&item=${encodeURIComponent(item.name)}&model=${encodeURIComponent(model)}">Diagnose this ${general?'item':'model'} <span>↗</span></a></article>`;}).join('')}</div>`; }
function renderSearch(query) { const normalized=query.toLowerCase(); const matches=[]; Object.entries(database).forEach(([name,data])=>Object.entries(data.items).forEach(([key,item])=>{if(`${name} ${item.name} ${item.description} ${item.models.join(' ')}`.toLowerCase().includes(normalized)) matches.push({name,key,item});})); title.textContent=query?`Results for “${query}”`:'Find any item.'; kicker.textContent='Item database / search'; copy.textContent='Choose an item to continue to its model list.'; back.classList.add('visible'); back.href='database.html'; results.innerHTML=matches.length?`<div class="database-results-heading"><div><p class="eyebrow dark-eyebrow">Search results</p><h2>${matches.length} item${matches.length===1?'':'s'} found.</h2></div></div><div class="database-card-grid">${matches.map((match,index)=>card(`database.html?category=${encodeURIComponent(match.name)}&item=${encodeURIComponent(match.key)}`,String(index+1).padStart(2,'0'),match.item.icon,match.item.name,`${match.name} · ${match.item.description}`)).join('')}</div>`:'<div class="database-empty"><strong>No exact match yet.</strong><p>Try a category, a broader item name, or describe the problem to AI Diagnose.</p></div>'; }

searchForm.addEventListener('submit',event=>{event.preventDefault();const query=searchInput.value.trim();window.location.href=query?`database.html?search=${encodeURIComponent(query)}`:'database.html';});
specifyForm?.addEventListener('submit', async event => { event.preventDefault(); const formData = new FormData(specifyForm); const item = String(formData.get('item') || '').trim(); const model = String(formData.get('model') || '').trim(); const category = String(formData.get('category') || 'Other'); const note = String(formData.get('note') || '').trim(); if (!item) return; const submitButton = specifyForm.querySelector('button[type="submit"]'); if (submitButton) submitButton.disabled = true; try { const response = await fetch('/api/items', { method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({ category, item, model, note }) }); if (!response.ok) throw new Error('shared database unavailable'); const record = await response.json(); window.location.href = `database.html?category=${encodeURIComponent(category)}&item=${encodeURIComponent(`${slugify(record.item)}-${record.id}`)}&added=1`; } catch { if (specifyStatus) specifyStatus.textContent = 'Could not reach the shared database. Try again when the workspace server is online.'; if (submitButton) submitButton.disabled = false; } });
async function bootDatabase() { await loadSharedItems(); if(searchQuery) renderSearch(searchQuery); else if(categoryName&&itemKey) renderModels(categoryName,itemKey); else if(categoryName) renderItems(categoryName); else renderCategories(); }
bootDatabase();
