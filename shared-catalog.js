const fields = 'id,category,item,model,note';
const table = 'repair_catalog_entries';
const pageSize = 250;

export async function readCatalogEntries(client) {
  const entries = [];
  for (let start = 0; ; start += pageSize) {
    const {data, error} = await client.from(table).select(fields).eq('review_status','approved')
      .order('created_at').order('id').range(start, start + pageSize - 1);
    if (error) throw error;
    entries.push(...data);
    if (data.length < pageSize) return entries;
  }
}

export async function submitCatalogEntry(client, entry) {
  const {data, error} = await client.from(table).insert(entry).select(fields+',review_status').single();
  if (error) throw error;
  return data;
}

export async function isCatalogModerator(client, userId) {
  const {data,error} = await client.from('repair_catalog_moderators')
    .select('user_id').eq('user_id',userId).maybeSingle();
  if (error) throw error;
  return Boolean(data);
}

export async function readCatalogSubmissions(client, userId) {
  const {data,error} = await client.from(table).select(fields+',review_status')
    .eq('submitted_by',userId).order('created_at',{ascending:false}).limit(50);
  if (error) throw error;
  return data;
}

export async function readCatalogQueue(client, userId) {
  const {data,error} = await client.from(table).select(fields+',submitted_by,created_at')
    .eq('review_status','pending').or(`submitted_by.is.null,submitted_by.neq.${userId}`)
    .order('created_at').order('id').limit(50);
  if (error) throw error;
  return data;
}

export async function reviewCatalogEntry(client, id, decision) {
  const {error} = await client.from(table).update({review_status:decision})
    .eq('id',id).eq('review_status','pending').select('id').single();
  if (error) throw error;
}
