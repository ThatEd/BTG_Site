-- Local staging only. Apply after 20261117_independent_part_designs.sql.
begin;
create table if not exists public.part_driver_optimization_private (
  design_id bigint primary key references public.part_designs(design_id) on delete cascade,
  team_id bigint not null,
  snapshot jsonb not null,
  created_at timestamptz not null default now()
);
alter table public.part_driver_optimization_private enable row level security;
revoke all on public.part_driver_optimization_private from public, anon, authenticated;
grant all on public.part_driver_optimization_private to service_role;

-- Calling the existing function and inserting the private snapshot in this
-- wrapper shares one transaction: an insert failure rolls the entire start back.
create or replace function public.start_part_development_optimized(
  p_team_id bigint, p_cost numeric, p_design jsonb, p_program jsonb, p_snapshot jsonb
) returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare v_result jsonb;
begin
  if p_snapshot is null or p_snapshot->>'version' is distinct from '1' then
    raise exception 'invalid optimization snapshot';
  end if;
  v_result := public.start_part_development(p_team_id, p_cost, p_design, p_program);
  if coalesce((v_result->>'ok')::boolean, false) then
    insert into public.part_driver_optimization_private(design_id, team_id, snapshot)
    values ((v_result->>'design_id')::bigint, p_team_id, p_snapshot);
  end if;
  return v_result;
end;
$$;
revoke all on function public.start_part_development_optimized(bigint, numeric, jsonb, jsonb, jsonb) from public, anon, authenticated;
grant execute on function public.start_part_development_optimized(bigint, numeric, jsonb, jsonb, jsonb) to service_role;
commit;
