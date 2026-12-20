-- Allow a product to be sold by the unit (single piece) in addition to the box.
alter table public.products add column if not exists sell_by_unit boolean not null default false;
alter table public.products add column if not exists unit_price integer;
