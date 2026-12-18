create table if not exists public.race_recording_sessions (
  race_id bigint not null references public.races(race_id),
  session_type text not null check (session_type in ('practice','qualifying','sprint','race')),
  results jsonb not null check (jsonb_typeof(results) = 'array'),
  note text not null default '',
  source_name text not null,
  updated_at timestamptz not null default now(),
  primary key (race_id, session_type)
);

create table if not exists public.race_recording_damage (
  race_id bigint not null,
  session_type text not null,
  event_index integer not null,
  event jsonb not null,
  primary key (race_id, session_type, event_index),
  foreign key (race_id, session_type) references public.race_recording_sessions(race_id, session_type) on delete cascade
);
alter table public.race_recording_sessions enable row level security;
alter table public.race_recording_damage enable row level security;
revoke all on public.race_recording_sessions, public.race_recording_damage from anon, authenticated;
grant all on public.race_recording_sessions, public.race_recording_damage to service_role;

-- Replace one session and its damage journal together. Re-imports are idempotent.
create or replace function public.import_race_recording(
  p_race_id bigint, p_session text, p_results jsonb, p_note text, p_source text, p_damage jsonb
) returns void language plpgsql security definer set search_path = public as $$
begin
  if p_session not in ('practice','qualifying','sprint','race')
     or jsonb_typeof(p_results) is distinct from 'array'
     or jsonb_typeof(p_damage) is distinct from 'array'
     or jsonb_array_length(p_results) = 0
     or jsonb_array_length(p_damage) > 100000 then
    raise exception 'Invalid recording';
  end if;
  insert into race_recording_sessions(race_id,session_type,results,note,source_name)
  values(p_race_id,p_session,p_results,coalesce(p_note,''),p_source)
  on conflict (race_id,session_type) do update set results=excluded.results,
    note=excluded.note, source_name=excluded.source_name, updated_at=now();
  delete from race_recording_damage where race_id=p_race_id and session_type=p_session;
  insert into race_recording_damage(race_id,session_type,event_index,event)
  select p_race_id,p_session,(ordinality-1)::integer,value
  from jsonb_array_elements(p_damage) with ordinality;
end;
$$;
revoke all on function public.import_race_recording(bigint,text,jsonb,text,text,jsonb) from public, anon, authenticated;
grant execute on function public.import_race_recording(bigint,text,jsonb,text,text,jsonb) to service_role;
