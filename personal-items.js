import { builtInTypes, findItemMatches } from './catalog-matching.js';
import { readCatalogEntries } from './shared-catalog.js?v=moderation';
import { readGuestItems, saveGuestItem, deleteGuestItem } from './guest-items.js';
import { getClient } from './auth.js?v=guest';

const table = 'repair_personal_items';
const columns = 'id,name,item,category,model';
const fields = ['name','item','category','model'];
const normalize = value => String(value || '').trim().toLowerCase();

export async function setupInventory(clientPromise, repairs, userId) {
  const guest = clientPromise === null;
  const form = document.querySelector('#inventory-editor');
  const status = document.querySelector('#inventory-status');
  const list = document.querySelector('#inventory-list');
  const search = document.querySelector('#inventory-search');
  const lookup = document.querySelector('#inventory-lookup');
  const description = document.querySelector('#inventory-description');
  const lookupStatus = document.querySelector('#inventory-lookup-status');
  const matchesPanel = document.querySelector('#inventory-matches');
  const find = document.querySelector('#inventory-find');
  const details = document.querySelector('#inventory-details');
  const save = document.querySelector('#inventory-save');
  const add = document.querySelector('#inventory-add');
  const remove = document.querySelector('#inventory-delete');
  const title = document.querySelector('#inventory-editor-title');
  const field = name => form.elements.namedItem(name);
  let client;
  let items = [];
  let editing = null;
  let busy = false;
  let catalog;

  function showDetails(visible) {
    details.hidden = save.hidden = !visible;
    field('name').required = field('item').required = visible;
  }

  function openEditor(record = null) {
    if (busy) return;
    editing = record;
    form.reset();
    lookup.hidden = Boolean(record);
    lookupStatus.textContent = '';
    matchesPanel.replaceChildren();
    showDetails(Boolean(record));
    title.textContent = record ? 'Edit item' : 'Add an item';
    remove.hidden = !record;
    for (const name of fields) field(name).value = record?.[name] || '';
    form.hidden = false;
    (record ? field('name') : description).focus();
  }

  function closeEditor() {
    form.hidden = true;
    editing = null;
    add.focus();
  }

  function render() {
    const query = normalize(search.value);
    const matches = items.filter(record => fields.some(name => normalize(record[name]).includes(query)));
    list.replaceChildren();
    if (!matches.length) {
      const empty = document.createElement('p');
      empty.textContent = items.length ? 'No items match your search.' : 'Add an item to start tracking your things.';
      list.append(empty);
      return;
    }
    for (const record of matches) {
      const card = document.createElement('article');
      card.className = 'workspace-item-card personal-item-card';
      const name = document.createElement('button');
      name.type = 'button';
      name.className = 'inventory-item-name';
      name.textContent = record.name;
      name.addEventListener('click', () => openEditor(record));
      const details = document.createElement('p');
      details.textContent = [record.item, record.category, record.model || 'Model unknown'].filter(Boolean).join(' · ');
      card.append(name, details);
      const relatedRepairs = repairs.filter(repair => normalize(repair.name) === normalize(record.item)
        && normalize(repair.model) === normalize(record.model));
      if (relatedRepairs.length) {
        const link = document.createElement('a');
        link.href = 'diagnosis.html?repair=' + encodeURIComponent(relatedRepairs[0].id);
        link.textContent = relatedRepairs.length === 1 ? 'Related repair' : 'Most recent related repair';
        card.append(link);
      }
      list.append(card);
    }
  }

  function setBusy(value) {
    busy = value;
    for (const control of form.elements) control.disabled = value;
    add.disabled = value || (!guest && !client);
  }

  setBusy(true);
  try {
    if (guest) items = readGuestItems();
    const service = guest ? null : await clientPromise;
    for (let start = 0; service; start += 250) {
      const {data,error} = await service.from(table).select(columns)
        .order('created_at').order('id').range(start,start+249);
      if (error) throw error;
      items.push(...data);
      if (data.length < 250) break;
    }
    client = service;
    status.textContent = guest ? 'Guest items are saved in this browser.' : '';
    render();
  } catch {
    status.textContent = 'Your items could not load. Refresh the page to try again.';
  } finally {
    setBusy(false);
  }
  if (!guest && !client) return;

  catalog = (guest ? getClient() : Promise.resolve(client))
    .then(readCatalogEntries).then(records => [...records,...builtInTypes]).catch(() => builtInTypes);

  add.addEventListener('click', () => openEditor());
  search.addEventListener('input', render);
  description.addEventListener('input', () => {
    matchesPanel.replaceChildren();
    lookupStatus.textContent = '';
    showDetails(false);
  });
  find.addEventListener('click', async () => {
    const phrase = description.value.trim();
    if (!phrase || busy) {
      description.focus();
      return;
    }
    matchesPanel.replaceChildren();
    lookupStatus.textContent = 'Checking the catalog…';
    const matches = findItemMatches(phrase,await catalog);
    if (form.hidden || editing || description.value.trim() !== phrase) return;
    const useMatch = match => {
      for (const name of ['item','category','model']) field(name).value = match[name] || '';
      if (!field('name').value) field('name').value = phrase;
      showDetails(true);
      field('name').focus();
    };
    lookupStatus.textContent = matches.length === 1 ? 'Catalog match found. Check the details and save your item.'
      : matches.length ? 'Choose a match, or identify the item with AI.'
      : 'No catalog match. Identify the item to continue.';
    if (matches.length === 1) useMatch(matches[0]);
    for (const match of matches.length > 1 ? matches : []) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'inventory-button secondary';
      button.textContent = [match.item,match.model,match.category].filter(Boolean).join(' · ');
      button.addEventListener('click', () => useMatch(match));
      matchesPanel.append(button);
    }
    const identify = document.createElement('button');
    identify.type = 'button';
    identify.className = 'inventory-button secondary';
    identify.textContent = 'Identify this item';
    identify.addEventListener('click', () => {
      try {
        const id = crypto.randomUUID();
        sessionStorage.setItem('repair-item-lookup:'+userId+':'+id,phrase);
        location.href = 'diagnosis.html?catalog=1&inventory='+encodeURIComponent(id);
      } catch {
        lookupStatus.textContent = 'This browser could not start the item lookup. Check whether session storage is enabled.';
      }
    });
    matchesPanel.append(identify);
  });
  document.querySelector('#inventory-cancel').addEventListener('click', closeEditor);
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (busy) return;
    if (details.hidden) {
      find.click();
      return;
    }
    const draft = Object.fromEntries(fields.map(name => [name,field(name).value.trim()]));
    if (!draft.name || !draft.item) {
      status.textContent = 'Enter a personal name and an item type.';
      field(draft.name ? 'item' : 'name').focus();
      return;
    }
    setBusy(true);
    status.textContent = 'Saving item…';
    try {
      let data;
      if (guest) data = saveGuestItem(draft,editing?.id);
      else {
        const change = editing ? client.from(table).update(draft).eq('id',editing.id) : client.from(table).insert(draft);
        const response = await change.select(columns).single();
        if (response.error) throw response.error;
        data = response.data;
      }
      items = editing ? items.map(record => record.id === data.id ? data : record) : [...items,data];
      search.value = '';
      render();
      closeEditor();
      status.textContent = 'Item saved.';
    } catch {
      status.textContent = 'Could not save the item. Your changes are still in the form.';
    } finally {
      setBusy(false);
      if (form.hidden) add.focus();
    }
  });

  remove.addEventListener('click', async () => {
    if (busy || !editing || !window.confirm(`Delete “${editing.name}” from My items?`)) return;
    setBusy(true);
    try {
      if (guest) deleteGuestItem(editing.id);
      else {
        const {error} = await client.from(table).delete().eq('id',editing.id).select('id').single();
        if (error) throw error;
      }
      items = items.filter(record => record.id !== editing.id);
      render();
      closeEditor();
      status.textContent = 'Item deleted.';
    } catch {
      status.textContent = 'Could not delete the item. Try again.';
    } finally {
      setBusy(false);
      if (form.hidden) add.focus();
    }
  });

  const selection = new URLSearchParams(location.search);
  if (selection.get('fromCatalog') === '1') {
    const item = (selection.get('item') || '').trim().slice(0,160);
    if (!item) return;
    openEditor();
    lookup.hidden = true;
    field('item').value = item;
    field('category').value = (selection.get('category') || '').trim().slice(0,100);
    field('model').value = (selection.get('model') || '').trim().slice(0,160);
    field('name').value = item.slice(0,120);
    showDetails(true);
    field('name').select();
    history.replaceState(null,'','workspace.html#my-items');
  }
}
