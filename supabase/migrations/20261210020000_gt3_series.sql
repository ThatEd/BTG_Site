-- GT3 becomes a first-class series on the site, alongside F1, F2 and XGT.
insert into public.series (series_id, name, tier, game_formula, sort_order, color, glow_color, race_name)
values ('GT3', 'GT3', 2, null, 55, '#c8102e', '#ef4444', null)
on conflict (series_id) do update
  set name = excluded.name,
      tier = excluded.tier,
      sort_order = excluded.sort_order,
      color = excluded.color,
      glow_color = excluded.glow_color;
