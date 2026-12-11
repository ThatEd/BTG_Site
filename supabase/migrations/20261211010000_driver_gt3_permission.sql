-- GT3 racing permission set by a team principal in a series ranked above GT.
alter table public."Drivers"
  add column if not exists gt3_permission text;

alter table public."Drivers"
  drop constraint if exists drivers_gt3_permission_check;

alter table public."Drivers"
  add constraint drivers_gt3_permission_check
  check (gt3_permission is null or gt3_permission in ('no', 'ask', 'auto', 'full'));
