-- Skinova store — Phase 0 migration.
-- Safe to re-run. Run in Supabase Dashboard > SQL Editor.
-- Existing products/settings data is not changed or deleted.

-- ============================================================
-- 1) Categories (dynamic, editable from the dashboard)
-- ============================================================
create table if not exists public.categories (
  id          text primary key,
  name        text not null,
  slug        text not null unique,
  description text,
  image       text,
  sort_order  integer not null default 0,
  active      boolean not null default true,
  created_at  timestamptz not null default now()
);

-- ============================================================
-- 2) Extra product columns (all optional)
-- ============================================================
alter table public.products add column if not exists slug text;
alter table public.products add column if not exists category_id text references public.categories(id) on delete set null;
alter table public.products add column if not exists short_description text;
alter table public.products add column if not exists show_new boolean not null default true;
alter table public.products add column if not exists show_best_seller boolean not null default false;
alter table public.products add column if not exists meta_title text;
alter table public.products add column if not exists meta_description text;

create unique index if not exists products_slug_key on public.products (slug) where slug is not null;
create index if not exists products_category_idx on public.products (category_id);
create index if not exists products_active_idx on public.products (active);

-- Existing products get their id as slug when no slug is set yet.
update public.products set slug = id where slug is null or slug = '';

-- ============================================================
-- 3) Offers / Packs (bundle of products with one offer price)
-- ============================================================
create table if not exists public.offers (
  id                uuid primary key default gen_random_uuid(),
  title             text not null,
  slug              text not null unique,
  description       text,
  short_description text,
  images            jsonb not null default '[]'::jsonb,
  image             text,
  price             integer not null default 0,   -- offer price
  original_price    integer,                      -- optional manual crossed-out price
  badge             text,
  start_date        date,
  end_date          date,
  active            boolean not null default true,
  sort_order        integer not null default 0,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);

create table if not exists public.offer_items (
  id           bigserial primary key,
  offer_id     uuid not null references public.offers(id) on delete cascade,
  product_id   text references public.products(id) on delete set null,
  product_name text not null,
  quantity     integer not null default 1 check (quantity > 0),
  unit_price   integer not null default 0,
  created_at   timestamptz not null default now(),
  unique (offer_id, product_id)
);

create index if not exists offer_items_offer_idx on public.offer_items (offer_id);

-- ============================================================
-- 4) Orders (saved by /api/order in addition to Telegram/Sheets)
-- ============================================================
create table if not exists public.orders (
  id              uuid primary key default gen_random_uuid(),
  order_number    text not null unique,
  customer_name   text not null,
  phone_number    text not null,
  wilaya          text not null,
  wilaya_id       integer,
  commune         text,
  commune_id      text,
  delivery_method text not null default 'home',
  desk            text,
  desk_id         text,
  address         text not null,
  notes           text,
  product_name    text,
  product_price   integer not null default 0,
  delivery_price  integer not null default 0,
  total_price     integer not null default 0,
  quantity        integer not null default 1,
  status          text not null default 'Pending',
  order_date      timestamptz not null default now(),
  items           jsonb not null default '[]'::jsonb,
  offer_id        uuid references public.offers(id) on delete set null,
  offer_slug      text,
  source          text,
  landing_path    text,
  utm_source      text,
  utm_medium      text,
  utm_campaign    text,
  utm_content     text,
  utm_term        text,
  fbclid          text,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

create index if not exists orders_created_idx on public.orders (created_at desc);
create index if not exists orders_status_idx on public.orders (status);
create index if not exists orders_offer_idx on public.orders (offer_id);

create table if not exists public.order_items (
  id         bigserial primary key,
  order_id   uuid not null references public.orders(id) on delete cascade,
  product_id text,
  offer_id   uuid references public.offers(id) on delete set null,
  kind       text not null default 'product',   -- 'product' | 'offer'
  name       text not null,
  quantity   integer not null default 1,
  unit_price integer not null default 0,
  subtotal   integer not null default 0,
  created_at timestamptz not null default now()
);

create index if not exists order_items_order_idx on public.order_items (order_id);

-- ============================================================
-- 5) updated_at trigger
-- ============================================================
create or replace function public.set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists orders_set_updated_at on public.orders;
create trigger orders_set_updated_at before update on public.orders
  for each row execute function public.set_updated_at();

drop trigger if exists offers_set_updated_at on public.offers;
create trigger offers_set_updated_at before update on public.offers
  for each row execute function public.set_updated_at();

-- ============================================================
-- 6) Row level security: server API only (service role key)
-- ============================================================
alter table public.categories enable row level security;
alter table public.offers enable row level security;
alter table public.offer_items enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;
