-- Hidden built-in ingredients and renamed subtitles in the configurator. Run once in the Supabase SQL editor.
-- Without this table the app keeps these changes in localStorage on that device only.

create table if not exists public.builder_overrides (
  id text primary key,
  kind text not null check (kind in ('hidden_option', 'section_label')),
  pillar_id text not null,
  key text not null,
  value text,
  created_at timestamptz not null default now()
);

alter table public.builder_overrides enable row level security;

drop policy if exists "builder_overrides_select" on public.builder_overrides;
create policy "builder_overrides_select" on public.builder_overrides
  for select to anon using (true);

drop policy if exists "builder_overrides_insert" on public.builder_overrides;
create policy "builder_overrides_insert" on public.builder_overrides
  for insert to anon with check (true);

drop policy if exists "builder_overrides_update" on public.builder_overrides;
create policy "builder_overrides_update" on public.builder_overrides
  for update to anon using (true) with check (true);

drop policy if exists "builder_overrides_delete" on public.builder_overrides;
create policy "builder_overrides_delete" on public.builder_overrides
  for delete to anon using (true);

-- Skip this line if the table is already part of the publication.
alter publication supabase_realtime add table public.builder_overrides;
