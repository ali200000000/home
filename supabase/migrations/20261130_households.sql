-- ENTWURF – bitte zuerst im Review prüfen, nicht automatisch ausführen.
--
-- Ausgangslage dieses Projekts:
--   public.app_state enthält einen gemeinsamen JSONB-Stand ohne user_id.
--   Der bisherige Stand wird deshalb einmalig dem Haushalt von
--   alida.budde@gmail.com zugeordnet. Für alle übrigen vorhandenen Auth-Nutzer
--   wird ein leerer persönlicher Haushalt angelegt.
--
-- Nach der App-Umstellung verwendet der Client nur noch die Tabellen unten;
-- public.app_state bleibt als unverändertes, gesperrtes Archiv erhalten.

create extension if not exists pgcrypto;

create table if not exists public.households (
  id uuid primary key default gen_random_uuid(),
  name text not null default 'Mein Haushalt',
  created_at timestamptz not null default now()
);

create table if not exists public.household_members (
  household_id uuid not null references public.households(id) on delete cascade,
  user_id uuid not null unique references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (household_id, user_id)
);

-- Ein Nutzer gehört höchstens einem Haushalt an. Die unique-Spalte oben ist
-- dafür zuständig; der Index macht die Anforderung auch bei älteren Setups klar.
create unique index if not exists household_members_one_household_per_user
  on public.household_members(user_id);

create or replace function public.my_household_id()
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select hm.household_id
  from public.household_members hm
  where hm.user_id = auth.uid()
  limit 1;
$$;

revoke all on function public.my_household_id() from public, anon;
grant execute on function public.my_household_id() to authenticated;

-- Bestehende Auth-Nutzer erhalten genau einen Haushalt. Der bisherige
-- gemeinsame app_state wird weiter unten ausschließlich Alidas Haushalt
-- zugeordnet.
do $$
declare
  existing_user record;
  new_household_id uuid;
begin
  for existing_user in select id from auth.users loop
    if not exists (
      select 1 from public.household_members hm where hm.user_id = existing_user.id
    ) then
      insert into public.households (name)
      values ('Mein Haushalt')
      returning id into new_household_id;

      insert into public.household_members (household_id, user_id)
      values (new_household_id, existing_user.id);
    end if;
  end loop;
end;
$$;

-- Normalisierte, haushaltsbezogene Daten. Die legacy_id dient nur dazu, die
-- bestehenden numerischen Rezept-IDs aus app_state sauber zu importieren.
create table if not exists public.recipes (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null default public.my_household_id()
    references public.households(id) on delete cascade,
  legacy_id bigint,
  name text not null,
  emoji text not null default '',
  color text not null default '#b5c5e8',
  image_url text,
  time text not null default 'mittel',
  tag text not null default 'Eigenes Rezept',
  ingredients jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (household_id, id),
  unique (household_id, legacy_id)
);

create table if not exists public.meal_plan (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null default public.my_household_id()
    references public.households(id) on delete cascade,
  recipe_id uuid not null,
  planned_for date not null,
  created_at timestamptz not null default now(),
  foreign key (household_id, recipe_id)
    references public.recipes(household_id, id)
    on update cascade
    on delete cascade,
  unique (household_id, recipe_id, planned_for)
);

create table if not exists public.locked_days (
  household_id uuid not null default public.my_household_id()
    references public.households(id) on delete cascade,
  planned_for date not null,
  primary key (household_id, planned_for)
);

create table if not exists public.shopping_items (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null default public.my_household_id()
    references public.households(id) on delete cascade,
  name text not null,
  done boolean not null default false,
  quantity text,
  category text,
  auto_generated boolean not null default false,
  source_key text,
  legacy_position integer,
  created_at timestamptz not null default now(),
  unique (household_id, legacy_position)
);

-- Einladungscodes bleiben ausschließlich in Security-Definer-Funktionen und
-- im SQL Editor sichtbar. Es gibt bewusst keine RLS-Policy für App-Nutzer.
create table if not exists public.invite_codes (
  code text primary key default gen_random_uuid()::text,
  household_id uuid references public.households(id) on delete cascade,
  used_by uuid references auth.users(id) on delete set null,
  expires_at timestamptz not null default now() + interval '7 days',
  created_at timestamptz not null default now()
);

-- Einmaliger Import des bisherigen gemeinsamen JSONB-Stands.
-- Wird durch die UNIQUE-Einschränkungen bei erneutem Ausführen nicht dupliziert.
do $$
declare
  owner_user_id uuid;
  owner_household_id uuid;
begin
  select id into owner_user_id
  from auth.users
  where lower(email) = 'alida.budde@gmail.com'
  limit 1;

  if owner_user_id is null then
    raise exception 'Der bestehende App-Stand wurde nicht migriert: Auth-Nutzer alida.budde@gmail.com wurde nicht gefunden.';
  end if;

  select household_id into owner_household_id
  from public.household_members
  where user_id = owner_user_id;

  insert into public.recipes (
    household_id, legacy_id, name, emoji, color, image_url, time, tag, ingredients
  )
  select
    owner_household_id,
    case when recipe.value ->> 'id' ~ '^-?[0-9]+$' then (recipe.value ->> 'id')::bigint end,
    coalesce(nullif(recipe.value ->> 'name', ''), 'Unbenanntes Rezept'),
    coalesce(recipe.value ->> 'emoji', ''),
    coalesce(recipe.value ->> 'color', '#b5c5e8'),
    nullif(recipe.value ->> 'imageUrl', ''),
    coalesce(recipe.value ->> 'time', 'mittel'),
    coalesce(recipe.value ->> 'tag', 'Eigenes Rezept'),
    coalesce(recipe.value -> 'ingredients', '[]'::jsonb)
  from public.app_state state
  cross join lateral jsonb_array_elements(coalesce(state.payload -> 'recipes', '[]'::jsonb)) as recipe(value)
  where state.id = 1
  on conflict (household_id, legacy_id) do nothing;

  insert into public.meal_plan (household_id, recipe_id, planned_for)
  select
    owner_household_id,
    recipe.id,
    (plan_item.key)::date
  from public.app_state state
  cross join lateral jsonb_each(coalesce(state.payload -> 'plans', '{}'::jsonb)) as plan_item(key, value)
  cross join lateral jsonb_array_elements_text(plan_item.value) as planned_recipe(legacy_id)
  join public.recipes recipe
    on recipe.household_id = owner_household_id
   and recipe.legacy_id = planned_recipe.legacy_id::bigint
  where state.id = 1
    and plan_item.key ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
    and planned_recipe.legacy_id ~ '^-?[0-9]+$'
  on conflict (household_id, recipe_id, planned_for) do nothing;

  insert into public.locked_days (household_id, planned_for)
  select owner_household_id, locked_day.key::date
  from public.app_state state
  cross join lateral jsonb_object_keys(coalesce(state.payload -> 'lockedDays', '{}'::jsonb)) as locked_day(key)
  where state.id = 1
    and locked_day.key ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
  on conflict do nothing;

  insert into public.shopping_items (
    household_id, name, done, quantity, category, auto_generated, source_key, legacy_position
  )
  select
    owner_household_id,
    coalesce(nullif(item.value ->> 'name', ''), 'Unbenannter Eintrag'),
    coalesce((item.value ->> 'done')::boolean, false),
    nullif(item.value ->> 'qty', ''),
    nullif(item.value ->> 'cat', ''),
    coalesce((item.value ->> 'auto')::boolean, false),
    nullif(item.value ->> 'key', ''),
    item.position::integer
  from public.app_state state
  cross join lateral jsonb_array_elements(coalesce(state.payload -> 'items', '[]'::jsonb)) with ordinality as item(value, position)
  where state.id = 1
  on conflict (household_id, legacy_position) do nothing;
end;
$$;

-- Nur eine Mitgliedschaft macht einen Haushalt sichtbar. Direkte Änderungen an
-- Haushalten oder Mitgliedschaften sind aus der App nicht erlaubt.
alter table public.households enable row level security;
alter table public.household_members enable row level security;
alter table public.recipes enable row level security;
alter table public.meal_plan enable row level security;
alter table public.locked_days enable row level security;
alter table public.shopping_items enable row level security;
alter table public.invite_codes enable row level security;

revoke all on public.households, public.household_members, public.invite_codes from anon, authenticated;
grant select on public.households, public.household_members to authenticated;
grant select, insert, update, delete on public.recipes, public.meal_plan, public.locked_days, public.shopping_items to authenticated;

drop policy if exists "members can read their household" on public.households;
create policy "members can read their household"
  on public.households for select to authenticated
  using (id = (select public.my_household_id()));

drop policy if exists "members can read household members" on public.household_members;
create policy "members can read household members"
  on public.household_members for select to authenticated
  using (household_id = (select public.my_household_id()));

drop policy if exists "members manage household recipes" on public.recipes;
create policy "members manage household recipes"
  on public.recipes for all to authenticated
  using (household_id = (select public.my_household_id()))
  with check (household_id = (select public.my_household_id()));

drop policy if exists "members manage household meal plan" on public.meal_plan;
create policy "members manage household meal plan"
  on public.meal_plan for all to authenticated
  using (household_id = (select public.my_household_id()))
  with check (household_id = (select public.my_household_id()));

drop policy if exists "members manage locked days" on public.locked_days;
create policy "members manage locked days"
  on public.locked_days for all to authenticated
  using (household_id = (select public.my_household_id()))
  with check (household_id = (select public.my_household_id()));

drop policy if exists "members manage shopping items" on public.shopping_items;
create policy "members manage shopping items"
  on public.shopping_items for all to authenticated
  using (household_id = (select public.my_household_id()))
  with check (household_id = (select public.my_household_id()));

-- Registrierung ist nur mit einem noch gültigen, unverbrauchten Code möglich.
create or replace function public.check_invite_code()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  invite text := nullif(trim(new.raw_user_meta_data ->> 'invite_code'), '');
  invite_row public.invite_codes%rowtype;
  target_household_id uuid;
begin
  if invite is null then
    raise exception 'Registrierung nur mit Einladungscode möglich.';
  end if;

  select * into invite_row
  from public.invite_codes
  where code = invite
  for update;

  if not found then
    raise exception 'Der Einladungscode ist ungültig.';
  end if;
  if invite_row.used_by is not null then
    raise exception 'Der Einladungscode wurde bereits verwendet.';
  end if;
  if invite_row.expires_at <= now() then
    raise exception 'Der Einladungscode ist abgelaufen.';
  end if;

  if invite_row.household_id is null then
    insert into public.households (name)
    values ('Mein Haushalt')
    returning id into target_household_id;
  else
    target_household_id := invite_row.household_id;
  end if;

  insert into public.household_members (household_id, user_id)
  values (target_household_id, new.id);

  update public.invite_codes
  set used_by = new.id
  where code = invite_row.code;

  return new;
end;
$$;

drop trigger if exists check_invite_code_on_auth_user on auth.users;
create trigger check_invite_code_on_auth_user
  after insert on auth.users
  for each row execute function public.check_invite_code();

-- Einladung für einen bestehenden Haushalt. Diese drei Funktionen sind die
-- einzigen Haushalts-Schreibwege, die die App aufrufen darf.
create or replace function public.create_household_invite()
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  household uuid := public.my_household_id();
  new_code text;
begin
  if household is null then
    raise exception 'Kein Haushalt für den aktuellen Nutzer gefunden.';
  end if;
  insert into public.invite_codes (household_id)
  values (household)
  returning code into new_code;
  return new_code;
end;
$$;

create or replace function public.join_household(invite text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  actor uuid := auth.uid();
  source_household uuid := public.my_household_id();
  invite_row public.invite_codes%rowtype;
begin
  if actor is null or source_household is null then
    raise exception 'Bitte melde dich an, um einem Haushalt beizutreten.';
  end if;

  select * into invite_row
  from public.invite_codes
  where code = nullif(trim(invite), '')
  for update;

  if not found or invite_row.household_id is null then
    raise exception 'Der Einladungscode ist ungültig.';
  end if;
  if invite_row.used_by is not null then
    raise exception 'Der Einladungscode wurde bereits verwendet.';
  end if;
  if invite_row.expires_at <= now() then
    raise exception 'Der Einladungscode ist abgelaufen.';
  end if;
  if invite_row.household_id = source_household then
    raise exception 'Du bist bereits Mitglied dieses Haushalts.';
  end if;

  update public.recipes set household_id = invite_row.household_id where household_id = source_household;
  -- meal_plan wird durch den zusammengesetzten Fremdschlüssel beim Rezept-Update
  -- automatisch in den Zielhaushalt verschoben.
  insert into public.locked_days (household_id, planned_for)
  select invite_row.household_id, planned_for
  from public.locked_days
  where household_id = source_household
  on conflict do nothing;
  delete from public.locked_days where household_id = source_household;
  -- legacy_position ist nur für den einmaligen app_state-Import relevant und
  -- würde beim Zusammenführen zweier Haushalte kollidieren können.
  update public.shopping_items set legacy_position = null where household_id = source_household;
  update public.shopping_items set household_id = invite_row.household_id where household_id = source_household;

  delete from public.household_members where user_id = actor;
  insert into public.household_members (household_id, user_id)
  values (invite_row.household_id, actor);

  update public.invite_codes set used_by = actor where code = invite_row.code;

  delete from public.households household
  where household.id = source_household
    and not exists (select 1 from public.household_members hm where hm.household_id = household.id);
end;
$$;

create or replace function public.leave_household()
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  actor uuid := auth.uid();
  new_household_id uuid;
begin
  if actor is null then
    raise exception 'Bitte melde dich an, um den Haushalt zu verlassen.';
  end if;

  insert into public.households (name)
  values ('Mein Haushalt')
  returning id into new_household_id;

  delete from public.household_members where user_id = actor;
  insert into public.household_members (household_id, user_id)
  values (new_household_id, actor);
end;
$$;

revoke all on function public.check_invite_code() from public, anon, authenticated;
revoke all on function public.create_household_invite() from public, anon;
revoke all on function public.join_household(text) from public, anon;
revoke all on function public.leave_household() from public, anon;
grant execute on function public.create_household_invite() to authenticated;
grant execute on function public.join_household(text) to authenticated;
grant execute on function public.leave_household() to authenticated;

-- Das bisherige globale app_state-Archiv bleibt erhalten, ist für die App aber
-- nicht mehr lesbar. Die neue App verwendet ausschließlich die Haushaltstabellen.
alter table public.app_state enable row level security;
revoke all on public.app_state from anon, authenticated;
drop policy if exists "members can read shared app state" on public.app_state;
drop policy if exists "members can create shared app state" on public.app_state;
drop policy if exists "members can update shared app state" on public.app_state;

-- Realtime für die neue App-Struktur.
do $$
declare
  table_name text;
begin
  foreach table_name in array array['recipes', 'meal_plan', 'locked_days', 'shopping_items'] loop
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime'
        and schemaname = 'public'
        and tablename = table_name
    ) then
      execute format('alter publication supabase_realtime add table public.%I', table_name);
    end if;
  end loop;
end;
$$;

-- Ersten Einladungscode (ohne Haushalt) im SQL Editor erzeugen:
-- insert into public.invite_codes default values returning code;
