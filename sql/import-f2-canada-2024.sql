begin;
do $$ begin
 if not exists (select 1 from races r join race_seasons s on s.season_id=r.season_id where r.race_id=186 and s.series_id='F2' and s.year=2024 and r.name='Canadian Grand Prix') then raise exception 'Unexpected race'; end if;
 if exists (select 1 from race_results where race_id=186) or exists (select 1 from race_qualifying where race_id=186) then raise exception 'Canada already has results'; end if;
end $$;
insert into public.race_qualifying (qual_id,race_id,session,driver_id,driver_name,team_id,position,q1_time_seconds,q2_time_seconds,q3_time_seconds) values
(1860050,186,'Q3',50,'Kaizer Navarro',14,1,72.9010009765625,73.2540054321289,72.25700378417969),
(1860066,186,'Q3',66,'Jules Kingsley',16,2,72.73100280761719,72.75,72.33800506591797),
(1860051,186,'Q3',51,'Jan Kaskela',19,3,73.44700622558594,73.06100463867188,72.5530014038086),
(1860036,186,'Q3',36,'Kanata Rivington',20,4,73.31500244140625,72.91699981689453,72.6570053100586),
(1860031,186,'Q3',31,'Gideon Lettink',16,5,73.09900665283203,73.34500122070312,72.81800079345703),
(1860022,186,'Q3',22,'Theodore Winters',11,6,73.15900421142578,72.97400665283203,72.87600708007812),
(1860026,186,'Q3',26,'Theo Rafael Amaro',13,7,72.98900604248047,73.34300231933594,72.99100494384766),
(1860028,186,'Q3',28,'James Michaels',20,8,72.81000518798828,73.0570068359375,73.3550033569336),
(1860033,186,'Q3',33,'Chenglin Yang',13,9,73.34600067138672,73.2550048828125,73.531005859375),
(1860029,186,'Q2',29,'Dan Ellis',18,10,73.06700134277344,73.42500305175781,null),
(1860030,186,'Q2',30,'Kaj ten Voorde',14,11,73.14700317382812,73.49800109863281,null),
(1860027,186,'Q2',27,'Orinoco Rios',17,12,73.34200286865234,73.51900482177734,null),
(1860023,186,'Q2',23,'Jack TEF',17,13,73.08300018310547,73.57600402832031,null),
(1860072,186,'Q2',72,'Aarav Archer',15,14,73.11000061035156,74.16600036621094,null),
(1860071,186,'Q2',71,'Lukus Wright',19,15,72.78600311279297,77.83600616455078,null),
(1860037,186,'Q1',37,'Reino Kärkkäinen',15,16,73.58200073242188,null,null),
(1860035,186,'Q1',35,'Jordan Hunter',12,17,73.60000610351562,null,null),
(1860039,186,'Q1',39,'Julio Jimenez',18,18,73.81500244140625,null,null),
(1860040,186,'Q1',40,'Aboba Abobovich',12,19,73.98700714111328,null,null),
(1860034,186,'Q1',34,'Fabian Stahl',11,20,74.21200561523438,null,null);
insert into public.race_results (result_id,race_id,driver_id,driver_name,team_id,entry_key,grid_position,finish_position,points,laps,time_or_gap,dnf,fastest_lap_seconds,successful_overtakes,failed_overtakes,successful_defends,failed_defends,grid_penalty,bonus_points,status,dnf_reason) values
(1860066,186,66,'Jules Kingsley',16,'16',2,1,25,70,'6007.484375',0,81.15300750732422,10,6,11,8,0,2,'Finished',null),
(1860050,186,50,'Kaizer Navarro',14,'14',1,2,18,70,'6013.322265625',0,81.22400665283203,7,5,11,6,0,2,'Finished',null),
(1860051,186,51,'Jan Kaskela',19,'19',3,3,15,70,'6019.94091796875',0,82.427001953125,7,10,4,5,0,0,'Finished',null),
(1860039,186,39,'Julio Jimenez',18,'18',17,4,12,70,'6028.8935546875',0,81.30000305175781,7,4,8,7,0,0,'Finished',null),
(1860029,186,29,'Dan Ellis',18,'18',10,5,10,70,'6032.5458984375',0,81.18800354003906,10,10,16,11,0,0,'Finished',null),
(1860031,186,31,'Gideon Lettink',16,'16',5,6,8,70,'6033.52685546875',0,81.76400756835938,5,5,7,2,0,0,'Finished',null),
(1860040,186,40,'Aboba Abobovich',12,'12',19,7,6,70,'6036.18408203125',0,81.63900756835938,23,18,9,10,0,0,'Finished',null),
(1860072,186,72,'Aarav Archer',15,'15',18,8,4,70,'6037.35986328125',0,81.88800048828125,10,12,9,9,4,0,'Finished',null),
(1860034,186,34,'Fabian Stahl',11,'11',20,9,2,70,'6038.587890625',0,81.63200378417969,9,13,9,3,0,0,'Finished',null),
(1860035,186,35,'Jordan Hunter',12,'12',16,10,1,70,'6044.8603515625',0,81.52100372314453,6,14,23,9,0,0,'Finished',null),
(1860023,186,23,'Jack TEF',17,'17',13,11,0,70,'6047.63232421875',0,83.406005859375,12,22,7,18,0,0,'Finished',null),
(1860036,186,36,'Kanata Rivington',20,'20',4,12,0,70,'6055.70947265625',0,84.22100067138672,6,11,29,13,0,0,'Finished',null),
(1860022,186,22,'Theodore Winters',11,'11',6,13,0,70,'6061.16650390625',0,82.69600677490234,3,13,6,12,0,0,'Finished',null),
(1860071,186,71,'Lukus Wright',19,'19',14,14,0,70,'6064.03662109375',0,83.60700225830078,11,25,16,17,0,0,'Finished',null),
(1860030,186,30,'Kaj ten Voorde',14,'14',11,15,0,70,'6066.24609375',0,83.06500244140625,8,20,13,16,0,0,'Finished',null),
(1860026,186,26,'Theo Rafael Amaro',13,'13',7,16,0,39,'3403.840087890625',1,87.91500091552734,8,6,4,5,0,0,'DNF',null),
(1860027,186,27,'Orinoco Rios',17,'17',12,17,0,39,'3404.084716796875',1,88.70700073242188,6,4,12,5,0,0,'DNF',null),
(1860037,186,37,'Reino Kärkkäinen',15,'15',15,18,0,39,'3404.623046875',1,87.05400085449219,9,5,2,4,0,0,'DNF',null),
(1860033,186,33,'Chenglin Yang',13,'13',9,19,0,36,'3298.53955078125',1,88.6760025024414,9,2,12,8,0,0,'DNF',null),
(1860028,186,28,'James Michaels',20,'20',8,20,0,36,'3298.936279296875',1,87.51300048828125,6,6,3,4,0,0,'DNF',null);

insert into season_driver_standings(season_id,driver_id,driver_name,position,points,wins,podiums,sprint_wins)
select 202403,r.driver_id,r.driver_name,999,0,0,0,0 from race_results r where r.race_id=186
and not exists (select 1 from season_driver_standings d where d.season_id=202403 and d.driver_id=r.driver_id);
-- Standings may already include points for a result that is absent from the ledger.
-- Rebuild from race and sprint results so importing cannot add those points twice.
with earned as (
 select x.driver_id,sum(coalesce(x.points,0)+coalesce(x.bonus_points,0)) points
 from (select race_id,driver_id,points,bonus_points from race_results
       union all select race_id,driver_id,points,bonus_points from race_sprints) x
 join races r on r.race_id=x.race_id where r.season_id=202403 group by x.driver_id
)
update season_driver_standings d set points=coalesce((select p.points from earned p where p.driver_id=d.driver_id),0)
where d.season_id=202403;
with ranked as (
 select d.driver_id,row_number() over(order by d.points desc,
  (select array_agg(n order by pos) from (
   select p.pos,count(rr.result_id) n from generate_series(1,22) p(pos)
   left join (select rr.* from race_results rr join races r on r.race_id=rr.race_id where r.season_id=202403) rr
    on rr.driver_id=d.driver_id and rr.finish_position=p.pos group by p.pos
  ) counts) desc,d.position,d.driver_id) pos
 from season_driver_standings d where d.season_id=202403
) update season_driver_standings d set position=ranked.pos from ranked where d.season_id=202403 and d.driver_id=ranked.driver_id;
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
) update season_team_standings t set position=ranked.pos from ranked where t.season_id=202403 and t.team_id=ranked.team_id;
commit;
