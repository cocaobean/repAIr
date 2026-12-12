const key = 'repairPersonalItems:local-guest';

export function readGuestItems() {
  const items = JSON.parse(localStorage.getItem(key) || '[]');
  return Array.isArray(items) ? items : [];
}

export function saveGuestItem(fields, id = crypto.randomUUID()) {
  const record = {...fields,id};
  const items = readGuestItems();
  const updated = items.some(item => item.id === id)
    ? items.map(item => item.id === id ? record : item)
    : [...items,record];
  localStorage.setItem(key,JSON.stringify(updated));
  return record;
}

export function deleteGuestItem(id) {
  localStorage.setItem(key,JSON.stringify(readGuestItems().filter(item => item.id !== id)));
}
