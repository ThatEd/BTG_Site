-- Atomic GT state + money commit.
-- Writes the engine state only when the version still matches, and applies the
-- driver/TP balance deltas in the same transaction.

create or replace function public.gt3_commit(
  p_data jsonb,
  p_version bigint,
  p_money jsonb default '[]'::jsonb
)
returns bigint
language plpgsql
security definer
set search_path = public
as $$
declare
  v bigint;
  item jsonb;
begin
  update public.gt3_state
     set data = p_data,
         version = version + 1,
         updated_at = now()
   where id = 'default'
     and version = p_version
  returning version into v;

  if v is null then
    return null;
  end if;

  for item in select * from jsonb_array_elements(coalesce(p_money, '[]'::jsonb)) loop
    if item->>'kind' = 'tp' then
      update public."TP Finances"
         set amount = (item->>'amount')::numeric
       where tp_name = item->>'name';
    elsif item->>'kind' = 'driver' then
      update public."Driver Finances"
         set amount = (item->>'amount')::numeric
       where driver_name = item->>'name';
    end if;
  end loop;

  return v;
end;
$$;

revoke all on function public.gt3_commit(jsonb, bigint, jsonb) from public;
revoke all on function public.gt3_commit(jsonb, bigint, jsonb) from anon, authenticated;
