do $dubai$
declare
  v_results jsonb := $results$[{"driver":"Mael Vauclair","car":"Ferrari 499P","position":1,"laps":52,"bestLapSeconds":105.947265625,"finished":true,"retired":false,"startingPos":5,"positionsGained":4,"finishTime":5632.928,"avgLap":108.326,"points":30},{"driver":"Killua Zoldyck","car":"Peugeot 9X8","position":2,"laps":52,"bestLapSeconds":105.93359375,"finished":true,"retired":false,"startingPos":2,"positionsGained":0,"finishTime":5636.043,"avgLap":108.385,"points":25},{"driver":"Adrian Eisenberg","car":"Toyota GR010","position":3,"laps":52,"bestLapSeconds":105.71875,"finished":true,"retired":false,"startingPos":6,"positionsGained":3,"finishTime":5640.064,"avgLap":108.463,"points":20},{"driver":"Seijuro Akashi","car":"Porsche 963","position":4,"laps":52,"bestLapSeconds":105.740234375,"finished":true,"retired":false,"startingPos":8,"positionsGained":4,"finishTime":5645.361,"avgLap":108.565,"points":15},{"driver":"Rage Potter","car":"BMW M Hybrid V8","position":5,"laps":52,"bestLapSeconds":106.259765625,"finished":true,"retired":false,"startingPos":11,"positionsGained":6,"finishTime":5662.441,"avgLap":108.893,"points":10},{"driver":"Jake Tildesley","car":"Honda ARX-06","position":6,"laps":52,"bestLapSeconds":105.94140625,"finished":true,"retired":false,"startingPos":9,"positionsGained":3,"finishTime":5663.928,"avgLap":108.922,"points":9},{"driver":"Mathias Kanst","car":"Porsche 963","position":7,"laps":52,"bestLapSeconds":106.1796875,"finished":true,"retired":false,"startingPos":17,"positionsGained":10,"finishTime":5665.129,"avgLap":108.945,"points":8},{"driver":"Robert Mand","car":"Porsche 963","position":8,"laps":52,"bestLapSeconds":105.88671875,"finished":true,"retired":false,"startingPos":10,"positionsGained":2,"finishTime":5665.58,"avgLap":108.953,"points":7},{"driver":"Matheus Vinicius","car":"SCG 007","position":9,"laps":52,"bestLapSeconds":105.359375,"finished":true,"retired":false,"startingPos":18,"positionsGained":9,"finishTime":5668.826,"avgLap":109.016,"points":6},{"driver":"Wilhelm Murkov","car":"Toyota GR010","position":10,"laps":52,"bestLapSeconds":105.7421875,"finished":true,"retired":false,"startingPos":4,"positionsGained":-6,"finishTime":5677.744,"avgLap":109.187,"points":5},{"driver":"Marko Zajc","car":"SCG 007","position":11,"laps":52,"bestLapSeconds":106.751953125,"finished":true,"retired":false,"startingPos":1,"positionsGained":-10,"finishTime":5685.861,"avgLap":109.343,"points":4},{"driver":"Rikun Ryujin","car":"Honda ARX-06","position":12,"laps":52,"bestLapSeconds":105.33984375,"finished":true,"retired":false,"startingPos":3,"positionsGained":-9,"finishTime":5687.705,"avgLap":109.379,"points":3},{"driver":"Rini Kaipo","car":"Alpine A424","position":13,"laps":52,"bestLapSeconds":106.7578125,"finished":true,"retired":false,"startingPos":15,"positionsGained":2,"finishTime":5697.561,"avgLap":109.568,"points":2},{"driver":"Mookie Maverick","car":"Alpine A424","position":14,"laps":52,"bestLapSeconds":106.55859375,"finished":true,"retired":false,"startingPos":14,"positionsGained":0,"finishTime":5699.645,"avgLap":109.609,"points":1},{"driver":"Adam Pleskot","car":"SCG 007","position":15,"laps":52,"bestLapSeconds":106.880859375,"finished":true,"retired":false,"startingPos":20,"positionsGained":5,"finishTime":5711.883,"avgLap":109.844,"points":0},{"driver":"Richard Hicks","car":"BMW M Hybrid V8","position":16,"laps":52,"bestLapSeconds":107.298828125,"finished":true,"retired":false,"startingPos":19,"positionsGained":3,"finishTime":5726.322,"avgLap":110.122,"points":0},{"driver":"Ricky Johnson","car":"Cadillac V-Series.R","position":17,"laps":52,"bestLapSeconds":107.744140625,"finished":true,"retired":false,"startingPos":21,"positionsGained":4,"finishTime":5729.24,"avgLap":110.178,"points":0},{"driver":"Stanisław Stonoga","car":"SCG 007","position":18,"laps":50,"bestLapSeconds":109.642578125,"finished":true,"retired":false,"startingPos":22,"positionsGained":4,"finishTime":5647.664,"avgLap":112.953,"points":0},{"driver":"Jaxson Struth","car":"Lamborghini SC63","position":19,"laps":49,"bestLapSeconds":109.78125,"finished":true,"retired":false,"startingPos":24,"positionsGained":5,"finishTime":5693.344,"avgLap":116.191,"points":0},{"driver":"Sunny Sunman","car":"Cadillac V-Series.R","position":20,"laps":48,"bestLapSeconds":112.701171875,"finished":true,"retired":false,"startingPos":23,"positionsGained":3,"finishTime":5661.84,"avgLap":117.955,"points":0},{"driver":"Nixon Brownlie","car":"Lamborghini SC63","position":21,"laps":51,"bestLapSeconds":106.037109375,"finished":false,"retired":true,"startingPos":7,"positionsGained":-14,"finishTime":5537.461,"avgLap":108.578,"points":0},{"driver":"Alex Thompson","car":"Peugeot 9X8","position":22,"laps":51,"bestLapSeconds":105.8203125,"finished":false,"retired":true,"startingPos":16,"positionsGained":-6,"finishTime":5552.98,"avgLap":108.882,"points":0},{"driver":"Robin Sato","car":"Ferrari 499P","position":23,"laps":51,"bestLapSeconds":105.693359375,"finished":false,"retired":true,"startingPos":12,"positionsGained":-11,"finishTime":5552.98,"avgLap":108.882,"points":0},{"driver":"Max Hartmann","car":"Porsche 963","position":24,"laps":39,"bestLapSeconds":106.380859375,"finished":false,"retired":true,"startingPos":13,"positionsGained":-11,"finishTime":4266.881,"avgLap":109.407,"points":0}]$results$::jsonb;
  v_damage jsonb := '[
    {"driver":"Max Hartmann","part":"aero_total","pct":60},
    {"driver":"Max Hartmann","part":"suspension_fl","pct":100},
    {"driver":"Max Hartmann","part":"suspension_rl","pct":100},
    {"driver":"Robin Sato","part":"suspension_fl","pct":100},
    {"driver":"Alex Thompson","part":"suspension_rl","pct":100},
    {"driver":"Adrian Eisenberg","part":"aero_total","pct":60},
    {"driver":"Adrian Eisenberg","part":"suspension_rl","pct":20},
    {"driver":"Adrian Eisenberg","part":"suspension_rr","pct":20},
    {"driver":"Wilhelm Murkov","part":"aero_total","pct":20},
    {"driver":"Wilhelm Murkov","part":"suspension_fl","pct":20},
    {"driver":"Wilhelm Murkov","part":"suspension_fr","pct":20},
    {"driver":"Wilhelm Murkov","part":"suspension_rl","pct":20},
    {"driver":"Wilhelm Murkov","part":"suspension_rr","pct":20},
    {"driver":"Marko Zajc","part":"suspension_rr","pct":20}
  ]'::jsonb;
  v record;
  v_old numeric;
begin
  perform pg_advisory_xact_lock(169);
  if not exists (
    select 1 from public.races r join public.race_seasons s on s.season_id=r.season_id
    where r.race_id=169 and s.series_id='XGT' and s.year=2024
  ) then raise exception 'Dubai XGT race not found'; end if;
  if exists (
    select 1 from jsonb_to_recordset(v_damage) as d(driver text,part text,pct numeric)
    where (select count(distinct r.team_id) from public.race_results r
           where r.race_id=168 and r.driver_name=d.driver and r.team_id>0) <> 1
  ) then raise exception 'Unable to identify a unique XGT team'; end if;
  if exists (
    select 1 from jsonb_to_recordset(v_damage) as d(driver text,part text,pct numeric)
    join public.race_results r on r.race_id=168 and r.driver_name=d.driver
    where (select count(*) from public."Team Finances" f where f.team_id=r.team_id) <> 1
  ) then raise exception 'A team finance account is missing or duplicated'; end if;

  insert into public.race_recording_sessions(race_id,session_type,results,note,source_name)
  values(169,'race',v_results,'','Manual damage entry')
  on conflict (race_id,session_type) do nothing;

  for v in
    with prices(part,repair,replacement) as (values
      ('aero_total',12000,45000),('suspension_fl',5000,22000),
      ('suspension_fr',5000,22000),('suspension_rl',6000,26000),('suspension_rr',6000,26000)
    )
    select d.driver,d.part,d.pct,r.team_id,r.entry_key,
      (select x->>'car' from jsonb_array_elements(v_results) x where x->>'driver'=d.driver limit 1) car,
      case when d.pct>40 then 'replacement' else 'repair' end charge_type,
      round(case when d.pct>40 then p.replacement::numeric else p.repair::numeric*d.pct/20 end) amount
    from jsonb_to_recordset(v_damage) as d(driver text,part text,pct numeric)
    join prices p on p.part=d.part
    join public.race_results r on r.race_id=168 and r.driver_name=d.driver
  loop
    select coalesce((select c.amount from public.xgt_damage_charges c
      where c.race_id=169 and c.session_type='race' and c.team_id=v.team_id
        and c.driver_name=v.driver and c.part=v.part),0) into v_old;
    update public."Team Finances" set amount=amount-(v.amount-v_old) where team_id=v.team_id;
    insert into public.race_recording_damage_summary
      (race_id,session_type,driver_key,driver_name,part,damage_count,worst_damage_pct)
    values(169,'race',v.driver,v.driver,v.part,1,v.pct)
    on conflict (race_id,session_type,driver_key,part) do update
      set damage_count=excluded.damage_count,worst_damage_pct=excluded.worst_damage_pct;
    insert into public.xgt_damage_charges
      (race_id,session_type,team_id,driver_name,car_name,part,damage_pct,incidents,charge_type,amount)
    values(169,'race',v.team_id,v.driver,v.car,v.part,v.pct,1,v.charge_type,v.amount)
    on conflict (race_id,session_type,team_id,driver_name,part) do update
      set car_name=excluded.car_name,damage_pct=excluded.damage_pct,incidents=excluded.incidents,
          charge_type=excluded.charge_type,amount=excluded.amount,updated_at=now();
  end loop;
end;
$dubai$;
