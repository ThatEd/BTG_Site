-- ═══════════════════════════════════════════════════════════════════════════
-- BTG GT marketplace — storage schema
--
-- Creates the tables behind the GT module (cars, listings, garages, teams,
-- entries, contracts, permissions and the ledger). The tables are closed to
-- anon/authenticated clients; the API must reach them with the service role
-- (or through SECURITY DEFINER RPCs added in a follow-up migration).
--
-- Ownership columns reference the live drivers table by id; there is no
-- duplicate driver table here.
-- ═══════════════════════════════════════════════════════════════════════════

create table if not exists public.gt3_config (
  id          text primary key default 'default',
  data        jsonb not null,
  updated_at  timestamptz not null default now()
);

create table if not exists public.gt3_car_catalog (
  id                text primary key,
  make              text not null,
  model             text not null,
  year              int  not null default 2024,
  new_price         numeric(12, 2) not null,
  used_price        numeric(12, 2) not null,
  top_speed_kph     int,
  zero_to_100_s     numeric(4, 2),
  weight_kg         int,
  power_hp          int,
  torque_nm         int,
  gears             int,
  aspiration        text,
  engine_layout     text,
  wheelbase_m       numeric(5, 3),
  rear_weight_pct   numeric(4, 1),
  displacement_l    numeric(4, 3),
  drive             text,
  class             text not null default 'GT',
  image             text,
  running_costs     jsonb,
  created_at        timestamptz not null default now()
);

create table if not exists public.gt3_car_listings (
  id               text primary key,
  car_id           text not null references public.gt3_car_catalog(id) on delete cascade,
  image            text,
  condition        text not null check (condition in ('new', 'used')),
  source           text not null default 'market' check (source in ('market', 'resale')),
  km               int  not null default 50,
  price            numeric(12, 2) not null,
  published        boolean not null default true,
  status           text not null default 'available' check (status in ('available', 'sold')),
  sold_at          timestamptz,
  sold_to_type     text,
  sold_to_id       text,
  sold_to_name     text,
  owned_car_id     text,
  created_at       timestamptz not null default now()
);

create table if not exists public.gt3_garage_locations (
  id            text primary key,
  country_code  text not null,
  country       text not null,
  city          text not null,
  region        text,
  lat           numeric(9, 6),
  lng           numeric(9, 6),
  cost_index    numeric(5, 2),
  units         jsonb not null,
  rents         jsonb not null,
  is_island     boolean not null default false
);

create table if not exists public.gt3_races (
  id                 text primary key,
  round              int not null,
  name               text not null,
  circuit            text not null,
  city               text not null,
  country_code       text not null,
  island             boolean not null default false,
  continent          text,
  lat                numeric(9, 6),
  lng                numeric(9, 6),
  start_date         date not null,
  end_date           date not null,
  arrival_deadline   date not null,
  days               int not null,
  format             text not null,
  races_per_weekend  int not null,
  entry_fee          numeric(12, 2) not null,
  status             text not null default 'scheduled',
  notes              text
);

create table if not exists public.gt3_f2_races (
  id            text primary key,
  name          text not null,
  circuit       text not null,
  city          text not null,
  country_code  text,
  start_date    date not null,
  end_date      date not null
);

create table if not exists public.gt3_teams (
  id               text primary key,
  name             text not null unique,
  owner_id         text not null,
  owner_name       text not null,
  budget           numeric(14, 2) not null default 0,
  racing_income    numeric(14, 2) not null default 0,
  salary_annual    numeric(12, 2) not null default 0,
  salary_monthly   numeric(12, 2) not null default 0,
  salary_paid_through date,
  color_primary    text,
  color_secondary  text,
  driver_ids       text[] not null default '{}',
  junior_ids       text[] not null default '{}',
  created_at       timestamptz not null default now()
);

create table if not exists public.gt3_owned_cars (
  id                      text primary key,
  car_id                  text not null references public.gt3_car_catalog(id),
  make                    text not null,
  model                   text not null,
  image                   text,
  listing_id              text,
  condition               text not null check (condition in ('new', 'used')),
  price                   numeric(12, 2) not null,
  base_price              numeric(12, 2) not null,
  km                      int not null default 50,
  owner_type              text not null check (owner_type in ('driver', 'team')),
  owner_id                text not null,
  owner_name              text not null,
  home_garage_id          text,
  purchased_at            timestamptz not null default now(),
  running_costs           jsonb,
  running_cost_annual     numeric(12, 2) not null default 0,
  running_costs_paid_until date,
  discount_applied        text
);

create table if not exists public.gt3_owned_garages (
  id                       text primary key,
  location_id              text not null references public.gt3_garage_locations(id),
  country_code             text not null,
  country                  text not null,
  city                     text not null,
  lat                      numeric(9, 6),
  lng                      numeric(9, 6),
  continent                text,
  size                     int not null,
  name                     text not null,
  ownership                text not null check (ownership in ('owned', 'rented')),
  unit_price               numeric(12, 2) not null,
  rent_monthly             numeric(12, 2),
  rent_months              int,
  rent_paid_until          date,
  price                    numeric(12, 2) not null,
  owner_type               text not null check (owner_type in ('driver', 'team')),
  owner_id                 text not null,
  owner_name               text not null,
  purchased_at             timestamptz not null default now(),
  running_costs            jsonb,
  running_cost_annual      numeric(12, 2) not null default 0,
  running_costs_paid_until date,
  discount_applied         text
);

create table if not exists public.gt3_race_entries (
  id               text primary key,
  race_id          text not null references public.gt3_races(id),
  race_name        text not null,
  entrant_type     text not null check (entrant_type in ('team', 'privateer')),
  entrant_id       text not null,
  entrant_name     text not null,
  driver_id        text not null,
  driver_name      text not null,
  owned_car_id     text not null,
  entry_fee        numeric(12, 2) not null default 0,
  transport_cost   numeric(12, 2) not null default 0,
  transport_mode   text,
  support_cost     numeric(12, 2) not null default 0,
  total            numeric(12, 2) not null default 0,
  status           text not null default 'entered',
  created_at       timestamptz not null default now(),
  withdrawn_at     timestamptz
);

create unique index if not exists gt3_race_entries_car_once_per_race
  on public.gt3_race_entries (race_id, owned_car_id)
  where status <> 'withdrawn';

create unique index if not exists gt3_race_entries_driver_once_per_race
  on public.gt3_race_entries (race_id, driver_id)
  where status <> 'withdrawn';

create table if not exists public.gt3_season_entries (
  id            text primary key,
  owned_car_id  text not null,
  car_label     text not null,
  owner_type    text not null check (owner_type in ('driver', 'team')),
  owner_id      text not null,
  owner_name    text not null,
  season        int not null,
  product       text not null,
  product_label text not null,
  price         numeric(12, 2) not null,
  status        text not null default 'active',
  purchased_at  timestamptz not null default now()
);

create table if not exists public.gt3_permission_requests (
  id                    text primary key,
  driver_id             text not null,
  driver_name           text not null,
  base_team             text,
  race_id               text references public.gt3_races(id),
  race_name             text,
  target_entrant_type   text,
  target_entrant_id     text,
  target_entrant_name   text,
  status                text not null default 'pending' check (status in ('pending', 'approved', 'denied')),
  requested_at          timestamptz not null default now(),
  decided_at            timestamptz,
  decided_by            text
);

create table if not exists public.gt3_contracts (
  id           text primary key,
  team_id      text not null references public.gt3_teams(id) on delete cascade,
  team_name    text not null,
  driver_id    text not null,
  driver_name  text not null,
  type         text not null check (type in ('season', 'race')),
  race_id      text references public.gt3_races(id),
  race_name    text,
  season       int not null,
  pay_seat     boolean not null default false,
  seat_fee     numeric(12, 2) not null default 0,
  status       text not null default 'active' check (status in ('active', 'cancelled')),
  signed_at    timestamptz not null default now()
);

create unique index if not exists gt3_contracts_unique_active
  on public.gt3_contracts (team_id, driver_id, type, coalesce(race_id, 'season'))
  where status = 'active';

create table if not exists public.gt3_transactions (
  id             bigserial primary key,
  at             timestamptz not null default now(),
  owner_type     text not null check (owner_type in ('driver', 'team', 'user')),
  owner_id       text not null,
  owner_name     text not null,
  type           text not null,
  label          text not null,
  amount         numeric(14, 2) not null,
  balance_after  numeric(14, 2) not null
);

create table if not exists public.gt3_counters (
  key    text primary key,
  value  bigint not null default 0
);

create index if not exists gt3_car_listings_car_status
  on public.gt3_car_listings (car_id, status, condition);

create index if not exists gt3_owned_cars_owner
  on public.gt3_owned_cars (owner_type, owner_id);

create index if not exists gt3_owned_cars_garage
  on public.gt3_owned_cars (home_garage_id);

create index if not exists gt3_owned_garages_owner
  on public.gt3_owned_garages (owner_type, owner_id);

create index if not exists gt3_race_entries_race
  on public.gt3_race_entries (race_id);

create index if not exists gt3_contracts_team
  on public.gt3_contracts (team_id, status);

create index if not exists gt3_transactions_owner
  on public.gt3_transactions (owner_type, owner_id, at desc);

-- Service-role only. No anon/authenticated policies are created.
alter table public.gt3_config               enable row level security;
alter table public.gt3_car_catalog          enable row level security;
alter table public.gt3_car_listings         enable row level security;
alter table public.gt3_garage_locations     enable row level security;
alter table public.gt3_races                enable row level security;
alter table public.gt3_f2_races             enable row level security;
alter table public.gt3_teams                enable row level security;
alter table public.gt3_owned_cars           enable row level security;
alter table public.gt3_owned_garages        enable row level security;
alter table public.gt3_race_entries         enable row level security;
alter table public.gt3_season_entries       enable row level security;
alter table public.gt3_permission_requests  enable row level security;
alter table public.gt3_contracts            enable row level security;
alter table public.gt3_transactions         enable row level security;
alter table public.gt3_counters             enable row level security;

revoke all on public.gt3_config               from anon, authenticated;
revoke all on public.gt3_car_catalog          from anon, authenticated;
revoke all on public.gt3_car_listings         from anon, authenticated;
revoke all on public.gt3_garage_locations     from anon, authenticated;
revoke all on public.gt3_races                from anon, authenticated;
revoke all on public.gt3_f2_races             from anon, authenticated;
revoke all on public.gt3_teams                from anon, authenticated;
revoke all on public.gt3_owned_cars           from anon, authenticated;
revoke all on public.gt3_owned_garages        from anon, authenticated;
revoke all on public.gt3_race_entries         from anon, authenticated;
revoke all on public.gt3_season_entries       from anon, authenticated;
revoke all on public.gt3_permission_requests  from anon, authenticated;
revoke all on public.gt3_contracts            from anon, authenticated;
revoke all on public.gt3_transactions         from anon, authenticated;
revoke all on public.gt3_counters             from anon, authenticated;

revoke all on sequence public.gt3_transactions_id_seq from anon, authenticated;

comment on table public.gt3_car_catalog is 'GT car catalogue, including the new-car specification.';
comment on table public.gt3_car_listings is 'Unique physical cars for sale. A listing can be sold once.';
comment on table public.gt3_owned_cars is 'Cars owned by a driver or team, with annual running costs.';
comment on table public.gt3_owned_garages is 'Garages owned or rented by a driver or team. Owned garages carry annual running costs.';
comment on table public.gt3_teams is 'GT teams, budgets, owner salary and racing income used for the salary cap.';
