-- QQCross companion wardrobe foundation.
-- Additive only: leaves the existing mascot, AI chat, game inventory and purchases untouched.
begin;

create table if not exists public.companion_profiles (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  companion_name text default null
    check (companion_name is null or char_length(btrim(companion_name)) between 1 and 24),
  equipped_items text[] not null default '{}'
    check (cardinality(equipped_items) <= 30),
  active_look_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.companion_bundles (
  id text primary key,
  title text not null,
  price_coins integer not null default 1000 check (price_coins >= 0),
  sort_order integer not null unique,
  is_active boolean not null default true
);

create table if not exists public.companion_catalog_items (
  id text primary key,
  bundle_id text not null references public.companion_bundles(id) on delete cascade,
  category text not null check (category in ('headwear','eyewear','beard','clothing','neck','extra')),
  title text not null,
  visual_key text not null,
  layer_order smallint not null default 10
);

create table if not exists public.companion_inventory (
  user_id uuid not null references public.profiles(id) on delete cascade,
  item_id text not null references public.companion_catalog_items(id) on delete restrict,
  acquired_at timestamptz not null default now(),
  primary key (user_id, item_id)
);

create table if not exists public.companion_purchases (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  bundle_id text not null references public.companion_bundles(id) on delete restrict,
  price_coins integer not null check (price_coins >= 0),
  created_at timestamptz not null default now(),
  unique (user_id, bundle_id)
);

create table if not exists public.companion_looks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 32),
  item_ids text[] not null default '{}'
    check (cardinality(item_ids) <= 30),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.companion_profiles
  drop constraint if exists companion_profiles_active_look_fk;
alter table public.companion_profiles
  add constraint companion_profiles_active_look_fk
  foreign key (active_look_id) references public.companion_looks(id) on delete set null;

create index if not exists companion_inventory_user_idx
  on public.companion_inventory(user_id);
create index if not exists companion_looks_user_updated_idx
  on public.companion_looks(user_id, updated_at desc);

insert into public.companion_bundles (id, title, price_coins, sort_order) values
  ('deputat', 'Депутат', 1000, 1),
  ('prisoner', 'Заключённый', 1000, 2),
  ('thief', 'Вор', 1000, 3),
  ('samurai', 'Самурай', 1000, 4),
  ('claw-hero', 'Супергерой с когтями', 1000, 5),
  ('cat', 'Кот', 1000, 6),
  ('old-man', 'Старичок', 1000, 7),
  ('chicken', 'Курочка', 1000, 8),
  ('traffic-controller', 'Регулировщик', 1000, 9),
  ('mummy', 'Мумия', 1000, 10)
on conflict (id) do update set
  title = excluded.title,
  price_coins = excluded.price_coins,
  sort_order = excluded.sort_order;

insert into public.companion_catalog_items
  (id, bundle_id, category, title, visual_key, layer_order) values
  ('deputat-hat', 'deputat', 'headwear', 'Форменная фуражка', 'deputat/hat', 30),
  ('deputat-suit', 'deputat', 'clothing', 'Деловой костюм', 'deputat/suit', 10),
  ('deputat-tie', 'deputat', 'neck', 'Красный галстук', 'deputat/tie', 20),
  ('deputat-case', 'deputat', 'extra', 'Портфель', 'deputat/briefcase', 40),

  ('prisoner-cap', 'prisoner', 'headwear', 'Тюремная шапочка', 'prisoner/cap', 30),
  ('prisoner-shirt', 'prisoner', 'clothing', 'Полосатая роба', 'prisoner/shirt', 10),
  ('prisoner-number', 'prisoner', 'extra', 'Номер заключённого', 'prisoner/number', 40),
  ('prisoner-chain', 'prisoner', 'neck', 'Тканевая повязка', 'prisoner/neck-wrap', 20),

  ('thief-mask', 'thief', 'eyewear', 'Маска вора', 'thief/mask', 30),
  ('thief-shirt', 'thief', 'clothing', 'Тёмная одежда', 'thief/outfit', 10),
  ('thief-bag', 'thief', 'extra', 'Мешок добычи', 'thief/bag', 40),
  ('thief-gloves', 'thief', 'extra', 'Перчатки', 'thief/gloves', 20),

  ('samurai-helmet', 'samurai', 'headwear', 'Шлем самурая', 'samurai/helmet', 30),
  ('samurai-armor', 'samurai', 'clothing', 'Лёгкие доспехи', 'samurai/armor', 10),
  ('samurai-sash', 'samurai', 'neck', 'Поясная лента', 'samurai/sash', 20),
  ('samurai-crest', 'samurai', 'extra', 'Эмблема клана', 'samurai/crest', 40),

  ('claw-hero-mask', 'claw-hero', 'eyewear', 'Маска героя', 'claw-hero/mask', 30),
  ('claw-hero-suit', 'claw-hero', 'clothing', 'Героический костюм', 'claw-hero/suit', 10),
  ('claw-hero-gloves', 'claw-hero', 'extra', 'Перчатки героя', 'claw-hero/gloves', 40),
  ('claw-hero-cape', 'claw-hero', 'neck', 'Короткий плащ', 'claw-hero/cape', 20),

  ('cat-ears', 'cat', 'headwear', 'Кошачьи ушки', 'cat/ears', 30),
  ('cat-whiskers', 'cat', 'extra', 'Усы', 'cat/whiskers', 40),
  ('cat-bib', 'cat', 'clothing', 'Пушистая жилетка', 'cat/bib', 10),
  ('cat-bow', 'cat', 'neck', 'Бантик', 'cat/bow', 20),

  ('old-man-hair', 'old-man', 'headwear', 'Седые волосы', 'old-man/hair', 30),
  ('old-man-beard', 'old-man', 'beard', 'Пышная борода', 'old-man/beard', 40),
  ('old-man-cardigan', 'old-man', 'clothing', 'Вязаный кардиган', 'old-man/cardigan', 10),
  ('old-man-scarf', 'old-man', 'neck', 'Шарф', 'old-man/scarf', 20),

  ('chicken-comb', 'chicken', 'headwear', 'Куриный гребешок', 'chicken/comb', 30),
  ('chicken-bib', 'chicken', 'clothing', 'Пёрышки на груди', 'chicken/bib', 10),
  ('chicken-bow', 'chicken', 'neck', 'Жёлтый бантик', 'chicken/bow', 20),
  ('chicken-wings', 'chicken', 'extra', 'Крылышки-накладки', 'chicken/wings', 40),

  ('traffic-cap', 'traffic-controller', 'headwear', 'Фуражка регулировщика', 'traffic-controller/cap', 30),
  ('traffic-vest', 'traffic-controller', 'clothing', 'Светоотражающий жилет', 'traffic-controller/vest', 10),
  ('traffic-whistle', 'traffic-controller', 'neck', 'Свисток', 'traffic-controller/whistle', 20),
  ('traffic-baton', 'traffic-controller', 'extra', 'Жезл', 'traffic-controller/baton', 40),

  ('mummy-wrap', 'mummy', 'headwear', 'Повязка на голову', 'mummy/head-wrap', 30),
  ('mummy-bandages', 'mummy', 'clothing', 'Бинтовые обмотки', 'mummy/bandages', 10),
  ('mummy-neck', 'mummy', 'neck', 'Бинт на шею', 'mummy/neck-wrap', 20),
  ('mummy-loose-bandage', 'mummy', 'extra', 'Свисающий бинт', 'mummy/loose-bandage', 40)
on conflict (id) do update set
  bundle_id = excluded.bundle_id,
  category = excluded.category,
  title = excluded.title,
  visual_key = excluded.visual_key,
  layer_order = excluded.layer_order;

alter table public.companion_profiles enable row level security;
alter table public.companion_bundles enable row level security;
alter table public.companion_catalog_items enable row level security;
alter table public.companion_inventory enable row level security;
alter table public.companion_purchases enable row level security;
alter table public.companion_looks enable row level security;

drop policy if exists "Companion bundles are readable" on public.companion_bundles;
create policy "Companion bundles are readable"
  on public.companion_bundles for select to anon, authenticated using (is_active);

drop policy if exists "Companion catalog is readable" on public.companion_catalog_items;
create policy "Companion catalog is readable"
  on public.companion_catalog_items for select to anon, authenticated using (
    exists (select 1 from public.companion_bundles b where b.id = bundle_id and b.is_active)
  );

drop policy if exists "Users read own companion profile" on public.companion_profiles;
create policy "Users read own companion profile"
  on public.companion_profiles for select to authenticated using ((select auth.uid()) = user_id);

drop policy if exists "Users read own companion inventory" on public.companion_inventory;
create policy "Users read own companion inventory"
  on public.companion_inventory for select to authenticated using ((select auth.uid()) = user_id);

drop policy if exists "Users read own companion purchases" on public.companion_purchases;
create policy "Users read own companion purchases"
  on public.companion_purchases for select to authenticated using ((select auth.uid()) = user_id);

drop policy if exists "Users read own saved companion looks" on public.companion_looks;
create policy "Users read own saved companion looks"
  on public.companion_looks for select to authenticated using ((select auth.uid()) = user_id);

revoke all on public.companion_profiles, public.companion_bundles,
  public.companion_catalog_items, public.companion_inventory,
  public.companion_purchases, public.companion_looks from anon, authenticated;
grant select on public.companion_bundles, public.companion_catalog_items to anon, authenticated;
grant select on public.companion_profiles, public.companion_inventory,
  public.companion_purchases, public.companion_looks to authenticated;

create schema if not exists private;
revoke all on schema private from public, anon;
grant usage on schema private to authenticated;

create or replace function private.set_companion_name(p_name text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_name text := btrim(coalesce(p_name, ''));
begin
  if v_user_id is null then raise exception 'authentication_required'; end if;
  if char_length(v_name) not between 1 and 24 then raise exception 'invalid_companion_name'; end if;
  insert into public.companion_profiles(user_id, companion_name)
  values (v_user_id, v_name)
  on conflict (user_id) do update
    set companion_name = excluded.companion_name, updated_at = now();
  return v_name;
end;
$$;

create or replace function private.purchase_companion_bundle(p_bundle_id text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_price integer;
  v_balance integer;
  v_item_ids text[];
begin
  if v_user_id is null then raise exception 'authentication_required'; end if;

  select price_coins into v_price
  from public.companion_bundles
  where id = p_bundle_id and is_active = true;
  if not found then raise exception 'bundle_not_available'; end if;

  select coins into v_balance
  from public.profiles
  where id = v_user_id
  for update;
  if not found then raise exception 'profile_not_found'; end if;

  if exists (
    select 1 from public.companion_purchases
    where user_id = v_user_id and bundle_id = p_bundle_id
  ) then
    return jsonb_build_object('ok', true, 'already_owned', true, 'balance', v_balance);
  end if;

  if v_balance < v_price then raise exception 'insufficient_coins'; end if;

  select array_agg(id order by layer_order, id) into v_item_ids
  from public.companion_catalog_items where bundle_id = p_bundle_id;
  if coalesce(cardinality(v_item_ids), 0) = 0 then raise exception 'bundle_has_no_items'; end if;

  update public.profiles set coins = coins - v_price where id = v_user_id;
  insert into public.companion_purchases(user_id, bundle_id, price_coins)
  values (v_user_id, p_bundle_id, v_price);
  insert into public.companion_inventory(user_id, item_id)
  select v_user_id, unnest(v_item_ids)
  on conflict (user_id, item_id) do nothing;

  select coins into v_balance from public.profiles where id = v_user_id;
  return jsonb_build_object(
    'ok', true, 'already_owned', false, 'bundle_id', p_bundle_id,
    'item_ids', to_jsonb(v_item_ids), 'balance', v_balance
  );
end;
$$;

create or replace function private.validate_companion_item_categories(p_item_ids text[])
returns void
language plpgsql
set search_path = ''
as $$
begin
  if exists (
    select 1
    from public.companion_catalog_items
    where id = any(coalesce(p_item_ids, '{}'::text[]))
      and category <> 'extra'
    group by category
    having count(*) > 1
  ) then
    raise exception 'duplicate_companion_category';
  end if;
end;
$$;

revoke all on function private.validate_companion_item_categories(text[]) from public, anon, authenticated;

create or replace function private.equip_companion_items(p_item_ids text[])
returns text[]
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_items text[] := coalesce(p_item_ids, '{}');
  v_owned_count integer;
begin
  if v_user_id is null then raise exception 'authentication_required'; end if;
  if cardinality(v_items) > 30 then raise exception 'too_many_items'; end if;
  if cardinality(v_items) <> (select count(distinct x) from unnest(v_items) as t(x)) then
    raise exception 'duplicate_items';
  end if;
  select count(*) into v_owned_count from public.companion_inventory
    where user_id = v_user_id and item_id = any(v_items);
  if v_owned_count <> cardinality(v_items) then raise exception 'item_not_owned'; end if;
  perform private.validate_companion_item_categories(v_items);

  insert into public.companion_profiles(user_id, equipped_items, active_look_id)
  values (v_user_id, v_items, null)
  on conflict (user_id) do update
    set equipped_items = excluded.equipped_items, active_look_id = null, updated_at = now();
  return v_items;
end;
$$;

create or replace function private.save_companion_look(p_name text, p_item_ids text[])
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_name text := btrim(coalesce(p_name, ''));
  v_items text[] := coalesce(p_item_ids, '{}');
  v_owned_count integer;
  v_look_id uuid;
begin
  if v_user_id is null then raise exception 'authentication_required'; end if;
  if char_length(v_name) not between 1 and 32 then raise exception 'invalid_look_name'; end if;
  if cardinality(v_items) > 30 then raise exception 'too_many_items'; end if;
  if cardinality(v_items) <> (select count(distinct x) from unnest(v_items) as t(x)) then
    raise exception 'duplicate_items';
  end if;
  select count(*) into v_owned_count from public.companion_inventory
    where user_id = v_user_id and item_id = any(v_items);
  if v_owned_count <> cardinality(v_items) then raise exception 'item_not_owned'; end if;
  perform private.validate_companion_item_categories(v_items);

  insert into public.companion_looks(user_id, name, item_ids)
  values (v_user_id, v_name, v_items)
  returning id into v_look_id;
  return v_look_id;
end;
$$;

create or replace function private.activate_companion_look(p_look_id uuid)
returns text[]
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_items text[];
  v_owned_count integer;
begin
  if v_user_id is null then raise exception 'authentication_required'; end if;
  select item_ids into v_items from public.companion_looks
    where id = p_look_id and user_id = v_user_id;
  if not found then raise exception 'look_not_found'; end if;
  select count(*) into v_owned_count from public.companion_inventory
    where user_id = v_user_id and item_id = any(v_items);
  if v_owned_count <> cardinality(v_items) then raise exception 'look_contains_unowned_item'; end if;
  perform private.validate_companion_item_categories(v_items);

  insert into public.companion_profiles(user_id, equipped_items, active_look_id)
  values (v_user_id, v_items, p_look_id)
  on conflict (user_id) do update
    set equipped_items = excluded.equipped_items,
        active_look_id = excluded.active_look_id, updated_at = now();
  return v_items;
end;
$$;

create or replace function private.rename_companion_look(p_look_id uuid, p_name text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_name text := btrim(coalesce(p_name, ''));
begin
  if v_user_id is null then raise exception 'authentication_required'; end if;
  if char_length(v_name) not between 1 and 32 then raise exception 'invalid_look_name'; end if;
  update public.companion_looks
    set name = v_name, updated_at = now()
    where id = p_look_id and user_id = v_user_id;
  if not found then raise exception 'look_not_found'; end if;
  return true;
end;
$$;

create or replace function private.delete_companion_look(p_look_id uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
begin
  if v_user_id is null then raise exception 'authentication_required'; end if;
  delete from public.companion_looks
    where id = p_look_id and user_id = v_user_id;
  if not found then raise exception 'look_not_found'; end if;
  return true;
end;
$$;

revoke all on function private.set_companion_name(text) from public, anon;
revoke all on function private.purchase_companion_bundle(text) from public, anon;
revoke all on function private.equip_companion_items(text[]) from public, anon;
revoke all on function private.save_companion_look(text, text[]) from public, anon;
revoke all on function private.activate_companion_look(uuid) from public, anon;
revoke all on function private.rename_companion_look(uuid, text) from public, anon;
revoke all on function private.delete_companion_look(uuid) from public, anon;
grant execute on function private.set_companion_name(text) to authenticated;
grant execute on function private.purchase_companion_bundle(text) to authenticated;
grant execute on function private.equip_companion_items(text[]) to authenticated;
grant execute on function private.save_companion_look(text, text[]) to authenticated;
grant execute on function private.activate_companion_look(uuid) to authenticated;
grant execute on function private.rename_companion_look(uuid, text) to authenticated;
grant execute on function private.delete_companion_look(uuid) to authenticated;

create or replace function public.set_companion_name(p_name text)
returns text language sql volatile security invoker set search_path = ''
as $$ select private.set_companion_name($1) $$;
create or replace function public.purchase_companion_bundle(p_bundle_id text)
returns jsonb language sql volatile security invoker set search_path = ''
as $$ select private.purchase_companion_bundle($1) $$;
create or replace function public.equip_companion_items(p_item_ids text[])
returns text[] language sql volatile security invoker set search_path = ''
as $$ select private.equip_companion_items($1) $$;
create or replace function public.save_companion_look(p_name text, p_item_ids text[])
returns uuid language sql volatile security invoker set search_path = ''
as $$ select private.save_companion_look($1, $2) $$;
create or replace function public.activate_companion_look(p_look_id uuid)
returns text[] language sql volatile security invoker set search_path = ''
as $$ select private.activate_companion_look($1) $$;
create or replace function public.rename_companion_look(p_look_id uuid, p_name text)
returns boolean language sql volatile security invoker set search_path = ''
as $$ select private.rename_companion_look($1, $2) $$;
create or replace function public.delete_companion_look(p_look_id uuid)
returns boolean language sql volatile security invoker set search_path = ''
as $$ select private.delete_companion_look($1) $$;

revoke all on function public.set_companion_name(text) from public, anon;
revoke all on function public.purchase_companion_bundle(text) from public, anon;
revoke all on function public.equip_companion_items(text[]) from public, anon;
revoke all on function public.save_companion_look(text, text[]) from public, anon;
revoke all on function public.activate_companion_look(uuid) from public, anon;
revoke all on function public.rename_companion_look(uuid, text) from public, anon;
revoke all on function public.delete_companion_look(uuid) from public, anon;
grant execute on function public.set_companion_name(text) to authenticated;
grant execute on function public.purchase_companion_bundle(text) to authenticated;
grant execute on function public.equip_companion_items(text[]) to authenticated;
grant execute on function public.save_companion_look(text, text[]) to authenticated;
grant execute on function public.activate_companion_look(uuid) to authenticated;
grant execute on function public.rename_companion_look(uuid, text) to authenticated;
grant execute on function public.delete_companion_look(uuid) to authenticated;

commit;
