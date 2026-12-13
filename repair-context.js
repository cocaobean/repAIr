import { readGuestItems } from './guest-items.js';

const preferenceKey = 'repairPreferences';
const currencies = [['USD','USD'],['CAD','CAD'],['GBP','GBP'],['EUR','EUR'],['AUD','AUD']];
const skills = [['beginner','Beginner'],['intermediate','Some experience'],['experienced','Experienced']];
const approaches = [['lowest-cost','Lowest reasonable cost'],['diy-first','Try DIY first'],['professional-first','Prefer professional help']];
const times = [['quick','Quick checks first'],['flexible','More time is okay']];
const optionValue = (options,value) => options.some(([code])=>code === value) ? value : '';
const normalize = value => String(value || '').trim().toLowerCase();

export async function readPersonalItems(client, userId) {
  if (!client) return readGuestItems();
  const items = [];
  for (let start = 0; ; start += 250) {
    const {data,error} = await client.from('repair_personal_items').select('id,name,item,category,model')
      .eq('owner_id',userId).order('created_at').order('id').range(start,start+249);
    if (error) throw error;
    items.push(...data);
    if (data.length < 250) return items;
  }
}

export function readRepairHistory(userId) {
  try {
    const data = JSON.parse(localStorage.getItem('repairHistory:'+userId) || '[]');
    return Array.isArray(data) ? data : [];
  } catch { return []; }
}

export function itemRepairs(item, items, repairs) {
  const sameTypeAndModel = record => normalize(record.item) === normalize(item.item) &&
    normalize(record.model) === normalize(item.model);
  const unique = items.filter(sameTypeAndModel).length === 1;
  return repairs.filter(record => record.itemId ? String(record.itemId) === String(item.id) :
    unique && item.model && normalize(record.name) === normalize(item.item) && normalize(record.model) === normalize(item.model));
}

function cleanPreferences(record = {}) {
  return {
    budget: Number.isFinite(record.budget) && record.budget >= 0 && record.budget <= 100000 ? record.budget : null,
    currency:optionValue(currencies,record.currency) || 'USD',
    skill:optionValue(skills,record.skill),
    approach:optionValue(approaches,record.approach),
    time:optionValue(times,record.time),
    tools:typeof record.tools === 'string' ? record.tools.trim().slice(0,300) : ''
  };
}

export function readRepairPreferences(user) {
  if (!user.isGuest) return cleanPreferences(user.user_metadata?.[preferenceKey] || {});
  try { return cleanPreferences(JSON.parse(localStorage.getItem(preferenceKey+':'+user.id) || '{}') || {}); }
  catch { return cleanPreferences(); }
}

export function repairPreferenceFields() {
  const options = (choices, blank) => (blank ? '<option value="">No preference</option>' : '') +
    choices.map(([value,label])=>'<option value="'+value+'">'+label+'</option>').join('');
  return '<label>Repair spending limit (optional)<input name="repairBudget" type="number" min="0" max="100000" step="0.01" inputmode="decimal" placeholder="e.g. 40" /></label>' +
    '<label>Currency<select name="repairCurrency">'+options(currencies,false)+'</select></label>' +
    '<label>Experience<select name="repairSkill">'+options(skills,true)+'</select></label>' +
    '<label>Repair approach<select name="repairApproach">'+options(approaches,true)+'</select></label>' +
    '<label>Time available<select name="repairTime">'+options(times,true)+'</select></label>' +
    '<label>Tools you already have (optional)<input name="repairTools" type="text" maxlength="300" placeholder="e.g. Phillips screwdriver, bike pump" /></label>';
}

export function fillRepairPreferenceFields(form, preferences) {
  for (const [name,value] of Object.entries(preferences)) {
    const field = form.elements.namedItem('repair'+name[0].toUpperCase()+name.slice(1));
    if (field) field.value = value ?? '';
  }
}

export async function saveRepairPreferences(user, client, form) {
  const values = new FormData(form);
  const budget = values.get('repairBudget');
  const cleaned = cleanPreferences({
    budget:budget === '' ? null : Number(budget),
    currency:values.get('repairCurrency'),
    skill:values.get('repairSkill'),
    approach:values.get('repairApproach'),
    time:values.get('repairTime'),
    tools:values.get('repairTools')
  });
  if (user.isGuest) localStorage.setItem(preferenceKey+':'+user.id,JSON.stringify(cleaned));
  else {
    const {data,error} = await client.auth.updateUser({data:{[preferenceKey]:cleaned}});
    if (error) throw error;
    user.user_metadata = data.user.user_metadata;
  }
  return cleaned;
}

export function hasRepairPreferences(preferences) {
  return preferences.budget !== null || Boolean(preferences.skill || preferences.approach || preferences.time || preferences.tools);
}

export function diagnosisPreferences(preferences) {
  if (!hasRepairPreferences(preferences)) return undefined;
  // Tool notes inform the AI but stay out of the separate web search request.
  return {...preferences,currency:preferences.budget === null ? '' : preferences.currency};
}
