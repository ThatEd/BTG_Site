begin;
create table if not exists public.season_driver_points_adjustments (
  season_id integer not null,
  driver_id integer not null,
  amount numeric not null,
  reason text not null,
  primary key (season_id, driver_id)
);
alter table public.season_driver_points_adjustments enable row level security;
revoke all on public.season_driver_points_adjustments from anon, authenticated;
grant all on public.season_driver_points_adjustments to service_role;
create temporary table expected_f2(position integer primary key, driver_name text unique, points numeric) on commit drop;
insert into expected_f2 values
(1,'Kaizer Navarro',82),(2,'Yosef Marks',69),(3,'Aboba Abobovich',62),
(4,'Daniel Park',62),(5,'Gideon Lettink',58),(6,'Theodore Winters',46),
(7,'James Michaels',45),(8,'Julio Jimenez',43),(9,'Orinoco Rios',42),
(10,'Kanata Rivington',36),(11,'Dan Ellis',36),(12,'Reino Kärkkäinen',34),
(13,'Fabian Stahl',33),(14,'Jack TEF',30),(15,'Theo Rafael Amaro',30),
(16,'Jules Kingsley',29),(17,'Kaj ten Voorde',25),(18,'Lucas Meers',25),
(19,'Chenglin Yang',25),(20,'Jan Kaskela',20),(21,'Jordan Hunter',14),
(22,'Stefano Shankar',6),(23,'Aarav Archer',4),(24,'Owethu Dlamini',2),
(25,'Lukus Wright',0);
do $$ begin
 if not exists(select 1 from race_seasons where season_id=202403 and series_id='F2' and year=2024)
 or (select count(*) from season_driver_standings where season_id=202403) <> 25
 or (select count(*) from season_driver_standings d join expected_f2 e on e.driver_name=d.driver_name where d.season_id=202403) <> 25
 then raise exception 'Unexpected F2 standings; no changes applied'; end if;
end $$;
with earned as (
 select x.driver_id,sum(coalesce(x.points,0)+coalesce(x.bonus_points,0)) points
 from (select race_id,driver_id,points,bonus_points from race_results
       union all select race_id,driver_id,points,bonus_points from race_sprints) x
 join races r on r.race_id=x.race_id where r.season_id=202403 group by x.driver_id
)
insert into season_driver_points_adjustments(season_id,driver_id,amount,reason)
select 202403,d.driver_id,e.points-coalesce(p.points,0),'Reconciled to supplied Canada standings'
from season_driver_standings d join expected_f2 e on e.driver_name=d.driver_name
left join earned p on p.driver_id=d.driver_id where d.season_id=202403
on conflict(season_id,driver_id) do update set amount=excluded.amount,reason=excluded.reason;
update season_driver_standings d set points=e.points,position=e.position
from expected_f2 e where d.season_id=202403 and d.driver_name=e.driver_name;
with earned as (
 select x.team_id,sum(coalesce(x.points,0)+coalesce(x.bonus_points,0)) points
 from (select race_id,team_id,points,bonus_points from race_results
       union all select race_id,team_id,points,bonus_points from race_sprints) x
 join races r on r.race_id=x.race_id where r.season_id=202403 group by x.team_id
)
update season_team_standings t set points=coalesce((select p.points from earned p where p.team_id=t.team_id),0)
where t.season_id=202403;
with ranked as (
 select team_id,row_number() over(order by points desc,position,team_id) pos
 from season_team_standings where season_id=202403
)
update season_team_standings t set position=r.pos from ranked r
where t.season_id=202403 and t.team_id=r.team_id;
commit;
