let database;
function openStore() {
  if (!database) database = new Promise((resolve,reject) => {
    const request = indexedDB.open('repair-diagnosis',1);
    request.onupgradeneeded = () => request.result.createObjectStore('drafts');
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  return database;
}
export async function readDraft(userId) {
  const db = await openStore();
  return new Promise((resolve,reject) => {
    const request = db.transaction('drafts','readonly').objectStore('drafts').get(userId);
    request.onsuccess = () => resolve(request.result || null);
    request.onerror = () => reject(request.error);
  });
}
export async function writeDraft(userId,value) {
  const db = await openStore();
  return new Promise((resolve,reject) => {
    const transaction = db.transaction('drafts','readwrite');
    transaction.objectStore('drafts').put(value,userId);
    transaction.oncomplete = resolve;
    transaction.onerror = () => reject(transaction.error);
    transaction.onabort = () => reject(transaction.error);
  });
}
