-- Skinova — order lifecycle, carrier fields, shipping logs and accounting.
-- Safe to re-run. Run in Supabase Dashboard > SQL Editor.

-- ============================================================
-- 1) New order statuses (map old values once)
-- ============================================================
update public.orders set status = case status
  when 'Pending'   then 'new'
  when 'Confirmed' then 'confirmed'
  when 'Shipped'   then 'shipped'
  when 'Delivered' then 'delivered'
  when 'Cancelled' then 'cancelled'
  else status
end
where status in ('Pending', 'Confirmed', 'Shipped', 'Delivered', 'Cancelled');

alter table public.orders alter column status set default 'new';

-- ============================================================
-- 2) Product cost price (buying price)
-- ============================================================
alter table public.products add column if not exists cost_price integer not null default 0;

-- ============================================================
-- 3) Order cost snapshot + carrier / lifecycle columns
-- ============================================================
alter table public.orders add column if not exists product_cost_total integer not null default 0;
alter table public.orders add column if not exists tracking_number text;
alter table public.orders add column if not exists carrier_status text;
alter table public.orders add column if not exists carrier_reference text;
alter table public.orders add column if not exists carrier_id text;
alter table public.orders add column if not exists carrier_tracking_url text;
alter table public.orders add column if not exists carrier_label_url text;
alter table public.orders add column if not exists shipped_at timestamptz;
alter table public.orders add column if not exists delivered_at timestamptz;
alter table public.orders add column if not exists carrier_delivery_fee integer;
alter table public.orders add column if not exists carrier_return_fee integer;
alter table public.orders add column if not exists shipment_error text;
alter table public.orders add column if not exists shipment_attempts integer not null default 0;
alter table public.orders add column if not exists last_shipment_attempt_at timestamptz;
alter table public.orders add column if not exists shipment_lock timestamptz;
alter table public.orders add column if not exists status_history jsonb not null default '[]'::jsonb;

alter table public.order_items add column if not exists unit_cost integer not null default 0;
alter table public.order_items add column if not exists cost_subtotal integer not null default 0;

-- ============================================================
-- 4) Accounting tables: ad spend + other expenses
-- ============================================================
create table if not exists public.ad_spend (
  id         bigserial primary key,
  date       date not null,
  source     text not null default 'meta',
  campaign   text,
  amount     integer not null default 0 check (amount >= 0),
  note       text,
  created_at timestamptz not null default now()
);

create table if not exists public.expenses (
  id         bigserial primary key,
  date       date not null,
  label      text not null,
  amount     integer not null default 0 check (amount >= 0),
  created_at timestamptz not null default now()
);

-- ============================================================
-- 5) Carrier API logs
-- ============================================================
create table if not exists public.shipping_logs (
  id         bigserial primary key,
  order_id   uuid references public.orders(id) on delete cascade,
  carrier    text,
  action     text not null,
  ok         boolean not null default false,
  message    text,
  details    jsonb,
  created_at timestamptz not null default now()
);

-- ============================================================
-- 6) Indexes
-- ============================================================
create index if not exists orders_tracking_idx on public.orders (tracking_number);
create index if not exists orders_carrier_ref_idx on public.orders (carrier_reference);
create index if not exists orders_status_created_idx on public.orders (status, created_at desc);
create index if not exists ad_spend_date_idx on public.ad_spend (date);
create index if not exists expenses_date_idx on public.expenses (date);
create index if not exists shipping_logs_order_idx on public.shipping_logs (order_id, created_at desc);

-- ============================================================
-- 7) RLS: server API only (service-role key). No public policies.
-- ============================================================
alter table public.ad_spend enable row level security;
alter table public.expenses enable row level security;
alter table public.shipping_logs enable row level security;
