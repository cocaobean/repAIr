create table public.repair_catalog_moderators (
  user_id uuid primary key references auth.users(id) on delete cascade
);
alter table public.repair_catalog_moderators enable row level security;
revoke all on public.repair_catalog_moderators from public, anon, authenticated;
grant select on public.repair_catalog_moderators to authenticated;
create policy "Check your own moderator grant" on public.repair_catalog_moderators
  for select to authenticated using (user_id = (select auth.uid()));

alter table public.repair_catalog_entries
  add column submitted_by uuid default auth.uid() references auth.users(id) on delete set null,
  add column review_status text not null default 'approved'
    check (review_status in ('pending', 'approved', 'rejected'));
alter table public.repair_catalog_entries alter column review_status set default 'pending';
drop policy "Members can browse the shared repair catalog" on public.repair_catalog_entries;
drop policy "Members can contribute to the shared repair catalog" on public.repair_catalog_entries;

create policy "Read published entries, your submissions or moderator queue" on public.repair_catalog_entries
  for select to authenticated using (
    review_status = 'approved' or submitted_by = (select auth.uid())
    or (select exists (select 1 from public.repair_catalog_moderators where user_id = auth.uid()))
  );
create policy "Members can submit pending catalog entries" on public.repair_catalog_entries
  for insert to authenticated with check (
    submitted_by = (select auth.uid()) and review_status = 'pending'
    and not coalesce((select (auth.jwt()->>'is_anonymous')::boolean), false)
  );
grant update (review_status) on public.repair_catalog_entries to authenticated;
create policy "Moderators can decide other members' pending entries" on public.repair_catalog_entries
  for update to authenticated
  using (
    review_status = 'pending' and submitted_by is distinct from (select auth.uid())
    and (select exists (select 1 from public.repair_catalog_moderators where user_id = auth.uid()))
  )
  with check (
    review_status in ('approved','rejected') and submitted_by is distinct from (select auth.uid())
    and (select exists (select 1 from public.repair_catalog_moderators where user_id = auth.uid()))
  );
drop index public.repair_catalog_entry_identity;
create unique index repair_catalog_active_identity on public.repair_catalog_entries
  (lower(category), lower(item), lower(model)) where review_status <> 'rejected';
create index repair_catalog_review_queue on public.repair_catalog_entries (created_at, id) where review_status = 'pending';
create index repair_catalog_submissions_by_user on public.repair_catalog_entries (submitted_by, created_at desc);

create table public.repair_personal_items (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  name text not null check (name = btrim(name) and char_length(name) between 1 and 120),
  category text not null default '' check (char_length(category) <= 100),
  item text not null check (item = btrim(item) and char_length(item) between 1 and 160),
  model text not null default '' check (char_length(model) <= 160)
);
create index repair_personal_items_by_owner on public.repair_personal_items (owner_id, created_at, id);
alter table public.repair_personal_items enable row level security;
revoke all on public.repair_personal_items from public, anon, authenticated;
grant select, delete on public.repair_personal_items to authenticated;
grant insert (name, category, item, model), update (name, category, item, model)
  on public.repair_personal_items to authenticated;
create policy "Manage your own personal items" on public.repair_personal_items
  for all to authenticated using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));
