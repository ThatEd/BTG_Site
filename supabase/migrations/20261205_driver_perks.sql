-- Driver-selected perk. Returned only by the authenticated driver's session.
alter table public."Drivers" add column if not exists driver_perk text;
alter table public."Drivers" drop constraint if exists drivers_driver_perk_check;
alter table public."Drivers" add constraint drivers_driver_perk_check check (
  driver_perk is null or driver_perk in (
    'street_expertise','unbreakable','pay_driver','engineers_brain','one_with_the_car',
    'early_bird','strong_finisher','fast_starter','slow_burner','level_headed',
    'momentum_driver','versatile','quick_learner'
  )
);
