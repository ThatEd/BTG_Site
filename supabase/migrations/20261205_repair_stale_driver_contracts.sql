begin;

-- Remove only the two stale same-series rows confirmed by contract_history:
-- each has a newer current contract for the same driver, team and series.
-- The history records remain intact for the public contract timeline.
delete from public."Contracts" c
using public."Drivers" d, public."Teams" t
where c.driver_id = d.driver_id
  and c.team_id = t.team_id
  and (
    (c.contract_id = 70 and d.full_name = 'Daniel Park' and t.series = 'F1'
      and exists (
        select 1 from public.contract_history old
        where old.entity_name = d.full_name and old.series = 'F1'
          and old.event = 'hire' and old.role = 'Junior' and old.is_current = false
      )
      and exists (
        select 1 from public.contract_history current
        where current.entity_name = d.full_name and current.series = 'F1'
          and current.event = 'signed:53' and current.role = 'Reserve' and current.is_current = true
      ))
    or
    (c.contract_id = 79 and d.full_name = 'Yosef Marks' and t.series = 'F1'
      and exists (
        select 1 from public.contract_history old
        where old.entity_name = d.full_name and old.series = 'F1'
          and old.event = 'hire' and old.role = 'Reserve' and old.is_current = false
      )
      and exists (
        select 1 from public.contract_history current
        where current.entity_name = d.full_name and current.series = 'F1'
          and current.event = 'transfer' and current.role = 'Driving' and current.is_current = true
      ))
  );

commit;
