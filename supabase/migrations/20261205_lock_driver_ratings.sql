begin;
-- Anonymous Supabase clients cannot read the source table or any ratings.
-- Authenticated access is unchanged; BTG's service-role gateway remains intact.
revoke all on table public."Drivers" from anon;
drop policy if exists anon_select_drivers on public."Drivers";

-- Public roster fields remain available without exposing ratings, salaries,
-- hidden game IDs, or private perk assignments.
create or replace view public.public_drivers as
  select driver_id, full_name, nation, driver_number, team_id, affiliation,
         affiliation_type, age, years_in_motorsport
  from public."Drivers";
revoke all on public.public_drivers from public, anon, authenticated;
grant select on public.public_drivers to anon;
commit;
