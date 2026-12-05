alter policy "Moderators can decide other members' pending entries"
  on public.repair_catalog_entries
  using (
    review_status = 'pending'
    and (select exists (select 1 from public.repair_catalog_moderators where user_id = auth.uid()))
  )
  with check (
    review_status in ('approved','rejected')
    and (select exists (select 1 from public.repair_catalog_moderators where user_id = auth.uid()))
  );

alter policy "Moderators can decide other members' pending entries"
  on public.repair_catalog_entries rename to "Moderators can decide pending entries";
