-- Allow the GT3 black/red lineup layout alongside the original layouts.
alter table public.lineup_series_settings
  drop constraint if exists lineup_series_settings_layout_check;

alter table public.lineup_series_settings
  add constraint lineup_series_settings_layout_check
  check (layout in ('f1', 'f2', 'fe12', 'gt500'));
