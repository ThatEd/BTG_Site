-- Track the in-game date when a contract offer reaches a terminal state.
-- Historical rejected/expired offers remain NULL because their exact close
-- date was not stored before this migration.
alter table public."Contract Offers"
  add column if not exists closed_on date;

create or replace function public.stamp_contract_offer_closed_on()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_series text;
begin
  if tg_op = 'UPDATE' then
    if new.result is not distinct from old.result then
      return new;
    end if;
  end if;

  if coalesce(new.result, '') in ('Accepted', 'Rejected', 'Expired') then
    select coalesce(loan.series, team.series)
      into v_series
      from public."Teams" team
      left join public."Teams" loan on loan.team_key = new.loan_team_key
     where team.team_id = new.team_id;

    new.closed_on := coalesce(new.closed_on, public.contract_game_date(v_series));
  else
    new.closed_on := null;
  end if;
  return new;
end;
$$;

drop trigger if exists contract_offer_capture_closed_on on public."Contract Offers";
create trigger contract_offer_capture_closed_on
  before insert or update of result on public."Contract Offers"
  for each row execute function public.stamp_contract_offer_closed_on();

revoke all on function public.stamp_contract_offer_closed_on() from public, anon, authenticated;
grant execute on function public.stamp_contract_offer_closed_on() to service_role;
