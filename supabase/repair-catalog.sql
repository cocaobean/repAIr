create table public.repair_catalog_entries (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  category text not null check (category = btrim(category) and char_length(category) between 1 and 100),
  item text not null check (item = btrim(item) and char_length(item) between 1 and 160),
  model text not null default '' check (model = btrim(model) and char_length(model) <= 160),
  note text not null default '' check (char_length(note) <= 500)
);

create unique index repair_catalog_entry_identity
  on public.repair_catalog_entries (lower(category), lower(item), lower(model));
create index repair_catalog_latest on public.repair_catalog_entries (created_at desc, id);

alter table public.repair_catalog_entries enable row level security;
revoke all on public.repair_catalog_entries from public, anon, authenticated;
grant select on public.repair_catalog_entries to authenticated;
grant insert (category, item, model, note) on public.repair_catalog_entries to authenticated;

create policy "Members can browse the shared repair catalog"
  on public.repair_catalog_entries for select to authenticated using (true);
create policy "Members can contribute to the shared repair catalog"
  on public.repair_catalog_entries for insert to authenticated
  with check ((select auth.uid()) is not null and not coalesce((select (auth.jwt()->>'is_anonymous')::boolean), false));
