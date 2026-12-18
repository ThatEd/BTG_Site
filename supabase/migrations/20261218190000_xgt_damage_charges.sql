create table if not exists public.xgt_damage_charges (
  race_id bigint not null references public.races(race_id),
  team_id bigint not null references public."Teams"(team_id),
  driver_name text not null,
  car_name text,
  part text not null,
  damage_pct numeric not null check (damage_pct between 20 and 100),
  incidents integer not null check (incidents > 0),
  charge_type text not null check (charge_type in ('repair','replacement')),
  amount numeric not null check (amount >= 0),
  updated_at timestamptz not null default now(),
  primary key (race_id,team_id,driver_name,part)
);
alter table public.xgt_damage_charges enable row level security;
revoke all on public.xgt_damage_charges from public, anon, authenticated;
grant all on public.xgt_damage_charges to service_role;

create or replace function public.reconcile_xgt_damage_charges(p_race_id bigint)
returns void language plpgsql security definer set search_path = public as $$
declare d record; delta numeric;
begin
  perform pg_advisory_xact_lock(p_race_id);
  if not exists (select 1 from races r join race_seasons s on s.season_id=r.season_id
                 where r.race_id=p_race_id and s.series_id='XGT') then return; end if;
  -- Never guess a team when the race result cannot identify the car.
  if exists (
    select 1 from race_recording_damage_summary s
    where s.race_id=p_race_id and s.session_type='race'
      and lower(s.part) in ('suspension_fl','suspension_fr','suspension_rl','suspension_rr',
        'brakes_fl','brakes_fr','brakes_rl','brakes_rr','aero_total','engine')
      and (select count(distinct r.team_id) from race_results r
           where r.race_id=p_race_id and lower(trim(r.driver_name))=lower(trim(s.driver_name)) and r.team_id>0) <> 1
  ) then raise exception 'Damage cannot be attributed to exactly one race team'; end if;

  create temporary table if not exists pg_temp.xgt_new_charges (
    team_id bigint, driver_name text, part text, damage_pct numeric, incidents integer,
    charge_type text, amount numeric
  ) on commit drop;
  truncate pg_temp.xgt_new_charges;
  insert into pg_temp.xgt_new_charges
  with prices(part,repair,replacement) as (values
    ('suspension_fl',5000,22000),('suspension_fr',5000,22000),
    ('suspension_rl',6000,26000),('suspension_rr',6000,26000),
    ('brakes_fl',2500,12000),('brakes_fr',2500,12000),
    ('brakes_rl',2000,10000),('brakes_rr',2000,10000),
    ('aero_total',12000,45000),('engine',65000,250000)
  ), mapped as (
    select distinct r.team_id::bigint, s.driver_name, lower(s.part) part,
      s.worst_damage_pct pct,s.damage_count n,p.repair,p.replacement
    from race_recording_damage_summary s join prices p on p.part=lower(s.part)
    join race_results r on r.race_id=s.race_id and lower(trim(r.driver_name))=lower(trim(s.driver_name)) and r.team_id>0
    where s.race_id=p_race_id and s.session_type='race'
  ) select team_id,driver_name,part,pct,n,
      case when pct>40 then 'replacement' else 'repair' end,
      round(n * case when pct>40 then replacement::numeric else repair::numeric*pct/20 end)
    from mapped;

  -- Reimports charge only the difference and refund removed or corrected entries.
  for d in
    select coalesce(n.team_id,o.team_id) team_id,
      coalesce(n.amount,0)-coalesce(o.amount,0) difference
    from pg_temp.xgt_new_charges n full join
      (select * from xgt_damage_charges where race_id=p_race_id) o
      on n.team_id=o.team_id and n.driver_name=o.driver_name and n.part=o.part
  loop
    if d.difference<>0 then
      update "Team Finances" set amount=amount-d.difference where team_id=d.team_id;
      if not found then raise exception 'Missing team finance account for team %',d.team_id; end if;
    end if;
  end loop;
  delete from xgt_damage_charges where race_id=p_race_id;
  insert into xgt_damage_charges(race_id,team_id,driver_name,car_name,part,damage_pct,incidents,charge_type,amount)
    select p_race_id,n.team_id,n.driver_name,
      (select x->>'car' from race_recording_sessions s cross join lateral jsonb_array_elements(s.results) x
       where s.race_id=p_race_id and s.session_type='race' and lower(trim(x->>'driver'))=lower(trim(n.driver_name)) limit 1),
      n.part,n.damage_pct,n.incidents,n.charge_type,n.amount from pg_temp.xgt_new_charges n;
end $$;
revoke all on function public.reconcile_xgt_damage_charges(bigint) from public, anon, authenticated;
grant execute on function public.reconcile_xgt_damage_charges(bigint) to service_role;

alter function public.import_race_recording(bigint,text,jsonb,text,text,jsonb) rename to import_race_recording_base;
create function public.import_race_recording(
  p_race_id bigint,p_session text,p_results jsonb,p_note text,p_source text,p_damage jsonb
) returns void language plpgsql security definer set search_path = public as $$
begin
  perform pg_advisory_xact_lock(p_race_id);
  perform public.import_race_recording_base(p_race_id,p_session,p_results,p_note,p_source,p_damage);
  if p_session='race' then perform public.reconcile_xgt_damage_charges(p_race_id); end if;
end $$;
revoke all on function public.import_race_recording(bigint,text,jsonb,text,text,jsonb) from public, anon, authenticated;
grant execute on function public.import_race_recording(bigint,text,jsonb,text,text,jsonb) to service_role;

