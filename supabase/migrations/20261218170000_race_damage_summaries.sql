-- Keep one summary per driver and part for each session.
create table if not exists public.race_recording_damage_summary (
  race_id bigint not null,
  session_type text not null,
  driver_key text not null,
  driver_name text not null,
  part text not null,
  damage_count integer not null check (damage_count > 0),
  worst_damage_pct numeric not null check (worst_damage_pct between 20 and 100),
  primary key (race_id, session_type, driver_key, part),
  foreign key (race_id, session_type) references public.race_recording_sessions(race_id, session_type) on delete cascade
);
alter table public.race_recording_damage_summary enable row level security;
revoke all on public.race_recording_damage_summary from anon, authenticated;
grant all on public.race_recording_damage_summary to service_role;

-- A damage incident is an observed crossing into the 20–100% range.
-- Repeated updates while a part remains damaged do not count again.
create or replace function public.race_damage_measure(p jsonb)
returns table(driver_key text, driver_name text, part text, incidents integer, worst numeric)
language sql immutable set search_path = public as $$
  with fields as (
    select coalesce(nullif(p->>'driver_key',''),nullif(p->>'driver','')) as k,
      nullif(p->>'driver','') as d, nullif(p->>'part','') as component,
      case when jsonb_typeof(p->'damage_pct')='number' then (p->>'damage_pct')::numeric end as pct,
      case when jsonb_typeof(p->'previous_pct')='number' then (p->>'previous_pct')::numeric end as prev
  )
  select k, coalesce(d,k), component,
    case when pct between 20 and 100 and coalesce(prev,0)<20
      and coalesce(p->>'event','') in ('increase','baseline') then 1 else 0 end,
    case when pct between 20 and 100 then pct end
  from fields where k is not null and component is not null
    and component !~* '(tyre|tire)'
$$;
revoke all on function public.race_damage_measure(jsonb) from public, anon, authenticated;
grant execute on function public.race_damage_measure(jsonb) to service_role;

insert into public.race_recording_damage_summary(race_id,session_type,driver_key,driver_name,part,damage_count,worst_damage_pct)
select d.race_id,d.session_type,m.driver_key,max(m.driver_name),m.part,sum(m.incidents)::integer,max(m.worst)
from public.race_recording_damage d
cross join lateral public.race_damage_measure(d.event) m
group by d.race_id,d.session_type,m.driver_key,m.part
having sum(m.incidents)>0 and max(m.worst) between 20 and 100
on conflict (race_id,session_type,driver_key,part) do update
set damage_count=excluded.damage_count,worst_damage_pct=excluded.worst_damage_pct,driver_name=excluded.driver_name;

create or replace function public.import_race_recording(
  p_race_id bigint, p_session text, p_results jsonb, p_note text, p_source text, p_damage jsonb
) returns void language plpgsql security definer set search_path = public as $$
begin
  if p_session not in ('practice','qualifying','sprint','race')
     or jsonb_typeof(p_results) is distinct from 'array'
     or jsonb_typeof(p_damage) is distinct from 'array'
     or jsonb_array_length(p_results)=0 or jsonb_array_length(p_damage)>100000 then
    raise exception 'Invalid recording';
  end if;
  insert into race_recording_sessions(race_id,session_type,results,note,source_name)
  values(p_race_id,p_session,p_results,coalesce(p_note,''),p_source)
  on conflict (race_id,session_type) do update set results=excluded.results,
    note=excluded.note,source_name=excluded.source_name,updated_at=now();
  delete from race_recording_damage_summary where race_id=p_race_id and session_type=p_session;
  -- The uploader sends summaries, with raw events supported for older callers.
  with summaries as (
    select x->>'driver_key' as k,coalesce(nullif(x->>'driver_name',''),x->>'driver_key') as d,
      x->>'part' as part,(x->>'damage_count')::integer as n,(x->>'worst_damage_pct')::numeric as worst
    from jsonb_array_elements(p_damage) x
    where jsonb_typeof(x->'damage_count')='number' and jsonb_typeof(x->'worst_damage_pct')='number'
  ), raw as (
    select m.driver_key k,max(m.driver_name) d,m.part,sum(m.incidents)::integer n,max(m.worst) worst
    from jsonb_array_elements(p_damage) x
    cross join lateral race_damage_measure(x) m
    where not (x ? 'damage_count')
    group by m.driver_key,m.part
  ), combined as (
    select * from summaries union all select * from raw
  )
  insert into race_recording_damage_summary(race_id,session_type,driver_key,driver_name,part,damage_count,worst_damage_pct)
  select p_race_id,p_session,k,max(d),part,sum(n)::integer,max(worst) from combined
  where k is not null and part is not null and part !~* '(tyre|tire)' and n>0 and worst between 20 and 100
  group by k,part;
end;
$$;
revoke all on function public.import_race_recording(bigint,text,jsonb,text,text,jsonb) from public, anon, authenticated;
grant execute on function public.import_race_recording(bigint,text,jsonb,text,text,jsonb) to service_role;

-- Retain the restricted raw journal until the backfill has been verified.
