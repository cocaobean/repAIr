grant select (id, category, item, model, note, created_at, review_status)
  on public.repair_catalog_entries to anon;
create policy "Guests can read approved catalog entries"
  on public.repair_catalog_entries for select to anon
  using (review_status = 'approved');
