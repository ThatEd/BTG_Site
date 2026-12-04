create table if not exists public.site_feature_flags (
  feature_key text primary key check (feature_key in ('driver_perks', 'car_optimization')),
  enabled boolean not null default false,
  updated_by text,
  updated_at timestamptz not null default now()
);

alter table public.site_feature_flags enable row level security;
revoke all on public.site_feature_flags from public, anon, authenticated;
grant all on public.site_feature_flags to service_role;

insert into public.site_feature_flags (feature_key, enabled)
values ('driver_perks', false), ('car_optimization', false)
on conflict (feature_key) do nothing;
