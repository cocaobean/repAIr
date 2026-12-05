const fields = 'id,category,item,model,note';
const table = 'repair_catalog_entries';
const pageSize = 250;

export async function readCatalogEntries(client) {
  const entries = [];
  for (let start = 0; ; start += pageSize) {
    const {data, error} = await client.from(table).select(fields)
      .order('created_at').order('id').range(start, start + pageSize - 1);
    if (error) throw error;
    entries.push(...data);
    if (data.length < pageSize) return entries;
  }
}

export async function submitCatalogEntry(client, entry) {
  const {data, error} = await client.from(table).insert(entry).select(fields).single();
  if (error) throw error;
  return data;
}
