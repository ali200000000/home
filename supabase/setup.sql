-- Run this once in Supabase: SQL Editor → New query → Run.
create table if not exists public.app_members (
  user_id uuid primary key references auth.users(id) on delete cascade,
  added_at timestamptz not null default now()
);

create table if not exists public.app_state (
  id integer primary key check (id = 1),
  payload jsonb not null,
  updated_at timestamptz not null default now()
);

alter table public.app_members enable row level security;
alter table public.app_state enable row level security;

revoke all on public.app_members from anon, authenticated;
revoke all on public.app_state from anon, authenticated;
grant select, insert, update on public.app_state to authenticated;

create or replace function public.app_is_member()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.app_members m where m.user_id = (select auth.uid())
  );
$$;
revoke all on function public.app_is_member() from public, anon;
grant execute on function public.app_is_member() to authenticated;

drop policy if exists "members can read shared app state" on public.app_state;
create policy "members can read shared app state"
  on public.app_state for select to authenticated
  using ((select public.app_is_member()));

drop policy if exists "members can create shared app state" on public.app_state;
create policy "members can create shared app state"
  on public.app_state for insert to authenticated
  with check (id = 1 and (select public.app_is_member()));

drop policy if exists "members can update shared app state" on public.app_state;
create policy "members can update shared app state"
  on public.app_state for update to authenticated
  using ((select public.app_is_member()))
  with check (id = 1 and (select public.app_is_member()));

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'app_state'
  ) then
    alter publication supabase_realtime add table public.app_state;
  end if;
end;
$$;

-- Private recipe photos: only household members can upload or read images.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('recipe-images', 'recipe-images', true, 8388608, array['image/jpeg','image/png','image/webp','image/gif','image/heic','image/heif'])
on conflict (id) do update set public = true, file_size_limit = 8388608,
  allowed_mime_types = array['image/jpeg','image/png','image/webp','image/gif','image/heic','image/heif'];

drop policy if exists "household members read recipe images" on storage.objects;
create policy "household members read recipe images" on storage.objects for select to authenticated
using (bucket_id = 'recipe-images' and (select public.app_is_member()));
drop policy if exists "household members upload recipe images" on storage.objects;
create policy "household members upload recipe images" on storage.objects for insert to authenticated
with check (bucket_id = 'recipe-images' and (select public.app_is_member()) and (storage.foldername(name))[1] = (select auth.uid())::text);

-- Versionsnummer gegen gegenseitiges Überschreiben: gespeichert wird nur,
-- wenn die Zeile noch die Version hat, die die App zuletzt gesehen hat.
alter table public.app_state add column if not exists version bigint not null default 0;

-- Alexa-Integration ---------------------------------------------------------
-- OAuth-Codes und -Token sind ausschließlich für die serverseitigen Edge
-- Functions bestimmt. Sie werden nie an Browser oder App-Clients ausgegeben.
create table if not exists public.alexa_oauth_authorization_codes (
  code_hash text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  client_id text not null,
  redirect_uri text not null,
  code_challenge text not null,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);

create table if not exists public.alexa_oauth_tokens (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  access_token_hash text not null unique,
  refresh_token_hash text not null unique,
  expires_at timestamptz not null,
  refresh_expires_at timestamptz not null,
  revoked_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists alexa_oauth_tokens_active_access_token
  on public.alexa_oauth_tokens (access_token_hash) where revoked_at is null;

alter table public.alexa_oauth_authorization_codes enable row level security;
alter table public.alexa_oauth_tokens enable row level security;
revoke all on public.alexa_oauth_authorization_codes from anon, authenticated;
revoke all on public.alexa_oauth_tokens from anon, authenticated;

-- Atomar, damit ein Sprachbefehl nie gleichzeitig mit der Web-App einen
-- anderen Stand überschreibt. Die Funktion kann nur mit dem Service-Role-Key
-- der Edge Function aufgerufen werden und prüft die Haushaltsmitgliedschaft.
create or replace function public.alexa_update_shopping_item(
  p_user_id uuid,
  p_action text,
  p_item text
)
returns table (found boolean, version bigint)
language plpgsql
security definer
set search_path = public
as $$
declare
  current_payload jsonb;
  current_version bigint;
  current_items jsonb;
  next_items jsonb;
  selected_position bigint;
  normalized_item text := lower(trim(p_item));
  category text;
begin
  if p_action not in ('add', 'complete') then
    raise exception 'Unsupported Alexa shopping action';
  end if;
  if normalized_item = '' or length(normalized_item) > 140 then
    raise exception 'Invalid shopping item';
  end if;
  if not exists (select 1 from public.app_members where user_id = p_user_id) then
    raise exception 'Mealy household membership required';
  end if;

  select payload, app_state.version into current_payload, current_version
    from public.app_state where id = 1 for update;
  if current_payload is null then
    current_payload := jsonb_build_object('recipes', '[]'::jsonb, 'plans', '{}'::jsonb, 'lockedDays', '{}'::jsonb, 'items', '[]'::jsonb, 'drugstoreItems', '[]'::jsonb);
    current_version := 0;
    insert into public.app_state (id, payload, version) values (1, current_payload, current_version)
    on conflict (id) do nothing;
    select payload, app_state.version into current_payload, current_version
      from public.app_state where id = 1 for update;
  end if;
  current_items := coalesce(current_payload->'items', '[]'::jsonb);

  if p_action = 'add' then
    category := case
      when normalized_item ~ 'zitrone|spinat|avocado|gurke|tomat|basilikum|erbse|paprika|salbei' then 'Obst & Gemüse'
      when normalized_item ~ 'ricotta|tofu|burrata|feta|butter|parmesan|eier?|hummus' then 'Kühlregal'
      when normalized_item ~ 'pasta|reis|brot|gnocchi|haselnuss|oliv|sojasauce' then 'Vorrat'
      else 'Sonstiges'
    end;
    next_items := current_items || jsonb_build_array(jsonb_build_object('name', trim(p_item), 'done', false, 'cat', category, 'auto', false, 'key', 'alexa:' || gen_random_uuid()::text));
    found := true;
  else
    select ordinality into selected_position
      from jsonb_array_elements(current_items) with ordinality as element(value, ordinality)
      where lower(trim(element.value->>'name')) = normalized_item
        and coalesce((element.value->>'done')::boolean, false) = false
      order by ordinality limit 1;
    found := selected_position is not null;
    select coalesce(jsonb_agg(case when ordinality = selected_position then value || jsonb_build_object('done', true) else value end order by ordinality), '[]'::jsonb)
      into next_items
      from jsonb_array_elements(current_items) with ordinality as element(value, ordinality);
  end if;

  update public.app_state
    set payload = jsonb_set(current_payload, '{items}', next_items, true),
        version = current_version + 1,
        updated_at = now()
    where id = 1;
  version := current_version + 1;
  return next;
end;
$$;
revoke all on function public.alexa_update_shopping_item(uuid, text, text) from public, anon, authenticated;
grant execute on function public.alexa_update_shopping_item(uuid, text, text) to service_role;
