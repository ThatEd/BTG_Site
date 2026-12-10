-- Team nationality (IOC three-letter code, same convention as Drivers.nation).
-- F1 keeps using the existing lookup fallback; F2 and XGT are stored here.
alter table public."Teams"
  add column if not exists nation text;

update public."Teams" set nation = 'FRA' where team_key = 'F2 ART';
update public."Teams" set nation = 'ITA' where team_key = 'F2 Prema';
update public."Teams" set nation = 'GBR' where team_key = 'F2 Rodin';
update public."Teams" set nation = 'FRA' where team_key = 'F2 DAMS';
update public."Teams" set nation = 'GBR' where team_key = 'F2 Invicta';
update public."Teams" set nation = 'NED' where team_key = 'F2 MP';
update public."Teams" set nation = 'NED' where team_key = 'F2 VAR';
update public."Teams" set nation = 'GBR' where team_key = 'F2 Hitech';
update public."Teams" set nation = 'ESP' where team_key = 'F2 Campos';
update public."Teams" set nation = 'ITA' where team_key = 'F2 Trident';

update public."Teams" set nation = 'JPN' where team_key = 'XGT B-Max';
update public."Teams" set nation = 'USA' where team_key = 'XGT Haas';
update public."Teams" set nation = 'USA' where team_key = 'XGT Andretti';
update public."Teams" set nation = 'FRA' where team_key = 'XGT IDEC Sport';
update public."Teams" set nation = 'GER' where team_key = 'XGT Schubert';
update public."Teams" set nation = 'ITA' where team_key = 'XGT Cetilar';
update public."Teams" set nation = 'DEN' where team_key = 'XGT High Class';
update public."Teams" set nation = 'SVK' where team_key = 'XGT ARC Bratislava';
update public."Teams" set nation = 'GBR' where team_key = 'XGT United Autosports';
update public."Teams" set nation = 'POL' where team_key = 'XGT IEC';
update public."Teams" set nation = 'GBR' where team_key = 'XGT TF Sport';
update public."Teams" set nation = 'CHN' where team_key = 'XGT Baxi DC Racing';
