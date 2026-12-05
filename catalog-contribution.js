import { getClient } from './auth.js';
import { submitCatalogEntry } from './shared-catalog.js';

const fields = {category:'Category', item:'Item type', model:'Model', note:'Note'};

export function wireCatalogContribution(form, status, {categories, onSave}) {
  const refine = form.querySelector('#specify-refine');
  const submit = form.querySelector('[type="submit"]');
  const review = form.querySelector('#specify-review');
  const preview = form.querySelector('#specify-suggestion');
  const datalist = form.querySelector('#catalog-categories');
  const names = Object.keys(fields);
  let suggestion;
  let busy = false;
  const input = name => form.elements.namedItem(name);
  const draft = () => Object.fromEntries(names.map(name => [name, input(name).value.trim()]));

  function updateCategories() {
    const choices = categories().sort((a,b) => a.localeCompare(b));
    datalist.replaceChildren(...choices.map(value => {
      const option = document.createElement('option');
      option.value = value;
      return option;
    }));
  }

  function hideReview() {
    review.hidden = true;
    suggestion = undefined;
    submit.disabled = busy;
  }

  function setBusy(value) {
    busy = value;
    refine.disabled = value;
    submit.disabled = value || !review.hidden;
    names.forEach(name => { input(name).readOnly = value; });
  }

  function entry() {
    const values = draft();
    if (!values.category || !values.item) {
      status.textContent = 'Enter a category and an item type.';
      input(values.category ? 'item' : 'category').focus();
      return null;
    }
    values.category = categories().find(name => name.toLowerCase() === values.category.toLowerCase()) ?? values.category;
    return values;
  }

  refine.addEventListener('click', async () => {
    if (busy || !form.reportValidity()) return;
    const current = entry();
    if (!current) return;
    hideReview();
    setBusy(true);
    status.textContent = 'Reviewing your entry…';
    try {
      const client = await getClient();
      const {data} = await client.auth.getSession();
      const token = data.session?.access_token;
      if (!token) {
        status.textContent = 'Sign in again to use AI review.';
        return;
      }
      const response = await fetch('/api/diagnose', {
        method:'POST',
        headers:{'Content-Type':'application/json', Authorization:`Bearer ${token}`},
        body:JSON.stringify({action:'refine-catalog', draft:current, categories:categories().slice(0,50)}),
        signal:AbortSignal.timeout(55000)
      });
      const payload = await response.json();
      if (payload.code === 'AI_NOT_CONFIGURED') {
        status.textContent = 'AI review will be available once the site’s OpenAI key is configured. You can submit manually now.';
        return;
      }
      if (!response.ok || !payload.result) throw new Error('Review unavailable');
      suggestion = payload.result;
      const changes = names.filter(name => suggestion[name] !== current[name]);
      if (!changes.length) {
        status.textContent = 'AI suggested no changes. Your entry is ready to submit.';
        return;
      }
      preview.replaceChildren(...changes.flatMap(name => {
        const label = document.createElement('dt');
        label.textContent = fields[name];
        const value = document.createElement('dd');
        value.textContent = `${current[name] || '(blank)'} → ${suggestion[name] || '(blank)'}`;
        return [label, value];
      }));
      review.hidden = false;
      status.textContent = 'Apply the suggestion or keep your version. You can edit the fields before submitting.';
    } catch {
      status.textContent = 'AI review is unavailable right now. Your entry is still here and you can submit it manually.';
    } finally {
      setBusy(false);
    }
  });

  form.querySelector('#specify-apply').addEventListener('click', () => {
    if (!suggestion) return;
    names.forEach(name => { input(name).value = suggestion[name]; });
    hideReview();
    input('item').focus();
    status.textContent = 'Suggestion applied. Review the fields before submitting.';
  });
  form.querySelector('#specify-dismiss').addEventListener('click', () => {
    hideReview();
    input('item').focus();
    status.textContent = 'Original entry kept.';
  });
  form.addEventListener('input', () => {
    if (!review.hidden) {
      hideReview();
      status.textContent = 'Entry changed. You can request another review or submit it now.';
    }
  });
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (busy || !review.hidden) return;
    const current = entry();
    if (!current) return;
    setBusy(true);
    status.textContent = 'Adding your entry…';
    try {
      const record = await submitCatalogEntry(await getClient(), current);
      await onSave(record);
      form.reset();
      updateCategories();
      const link = document.createElement('a');
      link.href = `database.html?search=${encodeURIComponent(record.item)}`;
      link.textContent = 'View matching items';
      status.replaceChildren('Added to the shared database. ', link);
    } catch (error) {
      status.textContent = error.code === '23505'
        ? 'This category, item type, and model are already in the shared database.'
        : 'Your entry could not be saved. Check your connection or sign in again and retry.';
    } finally {
      setBusy(false);
    }
  });
  updateCategories();
  return {updateCategories};
}
