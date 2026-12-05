import { repairCatalog } from './repair-catalog.js';
import { readCatalogEntries } from './shared-catalog.js?v=moderation';

const table = 'repair_personal_items';
const columns = 'id,name,item,category,model';
const fields = ['name','item','category','model'];
const normalize = value => String(value || '').trim().toLowerCase();

export async function setupInventory(clientPromise, repairs) {
  const form = document.querySelector('#inventory-editor');
  const status = document.querySelector('#inventory-status');
  const list = document.querySelector('#inventory-list');
  const search = document.querySelector('#inventory-search');
  const picker = document.querySelector('#inventory-picker');
  const add = document.querySelector('#inventory-add');
  const remove = document.querySelector('#inventory-delete');
  const title = document.querySelector('#inventory-editor-title');
  const field = name => form.elements.namedItem(name);
  let client;
  let items = [];
  let editing = null;
  let busy = false;
  const choices = [];
  const seen = new Set();

  function addChoices(label, records) {
    const group = document.createElement('optgroup');
    group.label = label;
    for (const record of records) {
      if (!record.item) continue;
      const key = JSON.stringify([record.category,record.item,record.model].map(normalize));
      if (seen.has(key)) continue;
      seen.add(key);
      const option = document.createElement('option');
      option.value = String(choices.length);
      option.textContent = [record.item,record.model,record.category].filter(Boolean).join(' · ');
      group.append(option);
      choices.push(record);
    }
    if (group.children.length) picker.append(group);
  }

  function openEditor(record = null) {
    if (busy) return;
    editing = record;
    form.reset();
    title.textContent = record ? 'Edit item' : 'Add an item';
    remove.hidden = !record;
    for (const name of fields) field(name).value = record?.[name] || '';
    form.hidden = false;
    (record ? field('name') : picker).focus();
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
    add.disabled = value || !client;
  }

  setBusy(true);
  try {
    const service = await clientPromise;
    for (let start = 0; ; start += 250) {
      const {data,error} = await service.from(table).select(columns)
        .order('created_at').order('id').range(start,start+249);
      if (error) throw error;
      items.push(...data);
      if (data.length < 250) break;
    }
    client = service;
    status.textContent = '';
    render();
  } catch {
    status.textContent = 'Your items could not load. Refresh the page to try again.';
  } finally {
    setBusy(false);
  }
  if (!client) return;

  addChoices('Saved repairs', repairs.map(repair => ({
    item:repair.name, category:repair.category, model:repair.model
  })));
  addChoices('Built-in catalog', Object.entries(repairCatalog).flatMap(([category, data]) =>
    Object.values(data.items).map(record => ({category,item:record.name,model:''}))));
  readCatalogEntries(client).then(records => addChoices('Shared catalog', records)).catch(() => {});

  add.addEventListener('click', () => openEditor());
  search.addEventListener('input', render);
  picker.addEventListener('change', () => {
    if (picker.value === '') return;
    const choice = choices[Number(picker.value)];
    for (const name of ['item','category','model']) field(name).value = choice[name] || '';
    field('name').focus();
  });
  document.querySelector('#inventory-cancel').addEventListener('click', closeEditor);
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (busy) return;
    const draft = Object.fromEntries(fields.map(name => [name,field(name).value.trim()]));
    if (!draft.name || !draft.item) {
      status.textContent = 'Enter a personal name and an item type.';
      field(draft.name ? 'item' : 'name').focus();
      return;
    }
    setBusy(true);
    status.textContent = 'Saving item…';
    try {
      const change = editing ? client.from(table).update(draft).eq('id',editing.id) : client.from(table).insert(draft);
      const {data,error} = await change.select(columns).single();
      if (error) throw error;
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
      const {error} = await client.from(table).delete().eq('id',editing.id).select('id').single();
      if (error) throw error;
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
}
