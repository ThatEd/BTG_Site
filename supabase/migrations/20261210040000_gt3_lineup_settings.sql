-- GT3 is a normal lineup series: give it a settings row so the standing
-- series bar, the studio and the public lineup page can select it.
insert into public.lineup_series_settings
  (series, layout, background, accent, title, season_start_year, season_start_number,
   numbered_seasons, number_style, series_logo, editor_config, season_label_format)
values
  ('GT3', 'gt500', 'dark', '#c8102e', 'DRIVER LINE-UP', 2024, 1,
   true, 'auto', 'logos/GT3.png', '{}'::jsonb, 'number_year')
on conflict (series) do nothing;
