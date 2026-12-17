-- ============================================================================
-- Checkout in Razorpay's window, coupon codes and receipt numbers.
--
--   * coupons:  codes an admin hands out. Percent or rupees off, for one
--               product or all, with an optional end date and use limit.
--               Each person can use a code once.
--   * orders:   now paid through a Razorpay order (rzp_order_id) instead of a
--               payment link. link_id and link_url stay for old rows only.
--               A coupon that covers the whole price gives access without a
--               payment, so amount_paise may be 0.
--   * receipts: every paid order gets the next receipt number.
--
-- All server only (service role). Safe to run more than once.
-- Needs 20261128000000_business.sql and 20261202000000_masterclass.sql.
-- ============================================================================

-- ----------------------------------------------------------------- coupons --
create table if not exists public.coupons (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code ~ '^[A-Z0-9][A-Z0-9_-]{2,23}$'),
  percent_off integer check (percent_off between 1 and 100),
  amount_off_paise integer check (amount_off_paise between 100 and 50000000),
  -- Empty means every product.
  product_id uuid references public.products (id) on delete cascade,
  -- Empty means no limit.
  max_uses integer check (max_uses between 1 and 1000000),
  ends_at timestamptz,
  active boolean not null default true,
  -- Only admins see it, e.g. "Diwali email".
  note text not null default '' check (char_length(note) <= 200),
  created_at timestamptz not null default now(),
  check ((percent_off is null) <> (amount_off_paise is null))
);

alter table public.coupons enable row level security;
revoke all on public.coupons from anon, authenticated;
grant all on public.coupons to service_role;

-- ------------------------------------------------------------------ orders --
alter table public.orders add column if not exists rzp_order_id text unique;
alter table public.orders add column if not exists list_paise integer;
alter table public.orders add column if not exists discount_paise integer not null default 0;
alter table public.orders add column if not exists coupon_id uuid references public.coupons (id) on delete set null;
alter table public.orders add column if not exists coupon_code text;
-- Razorpay's method (upi, card, netbanking, wallet...) or 'coupon' when free.
alter table public.orders add column if not exists payment_method text;
alter table public.orders add column if not exists receipt_no bigint unique;

update public.orders set list_paise = amount_paise where list_paise is null;

alter table public.orders drop constraint if exists orders_amount_paise_check;
alter table public.orders add constraint orders_amount_paise_check check (amount_paise >= 0);

create index if not exists orders_coupon_idx on public.orders (coupon_id) where coupon_id is not null;

create sequence if not exists public.order_receipt_seq;
revoke all on sequence public.order_receipt_seq from public, anon, authenticated;
grant usage, select on sequence public.order_receipt_seq to service_role;

update public.orders
set receipt_no = nextval('public.order_receipt_seq')
where receipt_no is null and status in ('paid', 'refunded');

-- --------------------------------------------------------------- functions --

-- Same as before, plus the receipt number. Returns true only the first time.
-- A renewal starts when the old access ends.
create or replace function public.mark_order_paid(p_order_id uuid, p_payment_id text)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  o orders;
  start_at timestamptz;
begin
  select * into o from orders where id = p_order_id for update;
  if o.id is null or o.status <> 'created' then
    return false;
  end if;
  perform pg_advisory_xact_lock(hashtext('order:' || coalesce(o.user_id::text, o.id::text)));

  select greatest(now(), max(x.access_until)) into start_at
  from orders x
  where x.user_id = o.user_id and x.status = 'paid'
    and x.kind = o.kind and x.course_id is not distinct from o.course_id;

  update orders
  set status = 'paid',
      payment_id = p_payment_id,
      paid_at = now(),
      receipt_no = nextval('public.order_receipt_seq'),
      access_until = case when o.days is null then null
                          else coalesce(start_at, now()) + make_interval(days => o.days) end
  where id = o.id;
  return true;
end
$$;

-- Starts an order, or with p_dry_run only checks that it could be started.
-- The website works out the discount; this checks the coupon's limits under a
-- lock, so the last use of a code can't be sold twice.
-- Returns {"id": ...} or {"error": "not_for_sale" | "invalid" | "already_used" | "used_up"}.
create or replace function public.create_order(
  p_user_id uuid,
  p_product_id uuid,
  p_coupon_id uuid,
  p_discount_paise integer,
  p_dry_run boolean default false
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  p products;
  c coupons;
  taken integer;
  total integer;
  new_id uuid;
begin
  select * into p from products where id = p_product_id and active;
  if p.id is null then
    return jsonb_build_object('error', 'not_for_sale');
  end if;

  total := p.amount_paise - coalesce(p_discount_paise, -1);
  if p_discount_paise is null or p_discount_paise < 0 or total < 0
     or (p_coupon_id is null and p_discount_paise <> 0)
     -- Razorpay's smallest payment is one rupee.
     or total between 1 and 99 then
    raise exception 'create_order: bad discount %', p_discount_paise;
  end if;

  if p_coupon_id is not null then
    perform pg_advisory_xact_lock(hashtext('coupon:' || p_coupon_id::text));
    select * into c from coupons where id = p_coupon_id;
    if c.id is null or not c.active or (c.ends_at is not null and c.ends_at <= now())
       or (c.product_id is not null and c.product_id <> p.id) then
      return jsonb_build_object('error', 'invalid');
    end if;
    if exists (
      select 1 from orders o
      where o.coupon_id = c.id and o.user_id = p_user_id and o.status in ('paid', 'refunded')
    ) then
      return jsonb_build_object('error', 'already_used');
    end if;
    if c.max_uses is not null then
      -- Payments made with it, and other people's checkouts still open.
      select count(*) into taken
      from orders o
      where o.coupon_id = c.id
        and (o.status in ('paid', 'refunded')
             or (o.status = 'created' and o.user_id is distinct from p_user_id
                 and o.created_at > now() - interval '30 minutes'));
      if taken >= c.max_uses then
        return jsonb_build_object('error', 'used_up');
      end if;
    end if;
  end if;

  if p_dry_run then
    return jsonb_build_object('id', null);
  end if;

  insert into orders (
    user_id, product_id, kind, course_id, title, days,
    list_paise, discount_paise, amount_paise, coupon_id, coupon_code
  )
  values (
    p_user_id, p.id, p.kind, p.course_id, p.title, p.days,
    p.amount_paise, p_discount_paise, total, c.id, c.code
  )
  returning id into new_id;
  return jsonb_build_object('id', new_id);
end
$$;

do $$
declare
  f text;
begin
  foreach f in array array[
    'mark_order_paid(uuid, text)', 'create_order(uuid, uuid, uuid, integer, boolean)'
  ] loop
    execute format('revoke all on function public.%s from public, anon, authenticated', f);
    execute format('grant execute on function public.%s to service_role', f);
  end loop;
end
$$;
