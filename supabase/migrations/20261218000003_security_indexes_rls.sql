-- Skinova — security, indexes and constraints.
-- Safe to re-run. Run in Supabase Dashboard > SQL Editor after the earlier migrations.

-- ============================================================
-- 1) Row level security on every table
--    Server routes use the service-role key (bypasses RLS).
--    Public customers may only CREATE an order; they cannot read,
--    update or delete any order or any other table.
-- ============================================================
alter table public.products    enable row level security;
alter table public.settings    enable row level security;
alter table public.categories  enable row level security;
alter table public.offers      enable row level security;
alter table public.offer_items enable row level security;
alter table public.orders      enable row level security;
alter table public.order_items enable row level security;

-- Public insert-only access for orders and their lines.
-- No select / update / delete policies exist: those are always denied.
drop policy if exists "orders_public_insert" on public.orders;
create policy "orders_public_insert" on public.orders
  for insert to anon, authenticated
  with check (true);

drop policy if exists "order_items_public_insert" on public.order_items;
create policy "order_items_public_insert" on public.order_items
  for insert to anon, authenticated
  with check (true);

-- Storefront reads go through the server API, so no public read policies
-- are needed on products, categories, offers, offer_items or settings.

-- ============================================================
-- 2) Indexes used by dashboard filters, exports and the storefront
-- ============================================================
create index if not exists orders_wilaya_idx     on public.orders (wilaya);
create index if not exists orders_phone_idx      on public.orders (phone_number);
create index if not exists orders_customer_idx   on public.orders (customer_name);
create index if not exists order_items_offer_idx on public.order_items (offer_id);
create index if not exists offer_items_offer_idx on public.offer_items (offer_id);
create index if not exists offer_items_product_idx on public.offer_items (product_id);
create index if not exists products_created_idx  on public.products (created_at desc);
create index if not exists products_slug_idx     on public.products (slug);
create index if not exists offers_active_idx     on public.offers (active);
create index if not exists categories_active_idx on public.categories (active);

-- ============================================================
-- 3) Safe non-negative amount checks (NOT VALID: enforced on new
--    rows, old rows are not scanned and can never break the migration)
-- ============================================================
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'orders_total_nonneg') then
    alter table public.orders add constraint orders_total_nonneg check (total_price >= 0) not valid;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'orders_quantity_positive') then
    alter table public.orders add constraint orders_quantity_positive check (quantity >= 1) not valid;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'products_price_nonneg') then
    alter table public.products add constraint products_price_nonneg check (price >= 0) not valid;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'offers_price_nonneg') then
    alter table public.offers add constraint offers_price_nonneg check (price >= 0) not valid;
  end if;
end $$;
