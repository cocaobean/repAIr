import { repairCatalog } from './repair-catalog.js';

function words(text) {
  return String(text || '').normalize('NFKC').toLowerCase().match(/[\p{L}\p{N}]+/gu)?.map(word =>
    word.length > 3 && word.endsWith('s') && !word.endsWith('ss') ? word.slice(0,-1) : word
  ).join(' ') || '';
}

export const builtInTypes = Object.entries(repairCatalog).flatMap(([category,data]) =>
  Object.values(data.items).flatMap(record =>
    [record.name,...record.models].map(item => ({category,item,model:''}))));

export function findItemMatches(description, records) {
  const query = words(description);
  if (!query) return [];
  const seen = new Set();
  const scored = [];
  for (const record of records) {
    const item = words(record.item);
    const model = words(record.model);
    const identity = JSON.stringify([words(record.category),item,model]);
    if (!item || seen.has(identity)) continue;
    seen.add(identity);
    const has = phrase => phrase && ` ${query} `.includes(` ${phrase} `);
    const score = has(model) ? 100 + model.length : !model && has(item) ? item.length : 0;
    if (score) scored.push({record,score});
  }
  const bestScore = scored.reduce((best,entry) => Math.max(best,entry.score),0);
  return scored.filter(entry => entry.score === bestScore).map(entry => entry.record);
}

export function isListedItem(entry, records) {
  return records.some(record => words(record.item) === words(entry.item)
    && words(record.category) === words(entry.category)
    && (!entry.model || words(record.model) === words(entry.model)));
}
