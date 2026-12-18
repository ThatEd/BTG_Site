(function () {
  'use strict';
  var file = document.getElementById('file'), race = document.getElementById('race');
  var session = document.getElementById('session'), note = document.getElementById('note');
  var save = document.getElementById('save'), status = document.getElementById('status');
  var recording = null, filename = '', loadId = 0;
  var endpoint = 'https://jocmjietuviegelluiev.supabase.co/functions/v1/api';
  function ready() { save.disabled = !recording || !race.value; }
  function rows(db, sql) {
    var result = db.exec(sql)[0];
    return result ? result.values.map(function (values) {
      return Object.fromEntries(result.columns.map(function (key, i) { return [key, values[i]]; }));
    }) : [];
  }
  fetch('cache/public-data.json').then(function (r) { return r.json(); }).then(function (cache) {
    var seasons = new Map((cache.race_seasons || []).map(function (s) { return [String(s.season_id), s]; }));
    (cache.races || []).slice().sort(function (a,b) { return a.season_id-b.season_id || a.round_number-b.round_number; }).forEach(function (r) {
      var s = seasons.get(String(r.season_id));
      if (s) race.add(new Option(s.series_id + ' ' + s.year + ' · R' + r.round_number + ' · ' + r.name, r.race_id));
    });
  }).catch(function () { status.textContent = 'Could not load races.'; });
  race.addEventListener('change', ready);
  file.addEventListener('change', async function () {
    var id = ++loadId;
    recording = null; ready();
    if (!file.files[0]) return;
    filename = file.files[0].name;
    status.textContent = 'Reading recording…';
    var db;
    try {
      var sql = await initSqlJs({ locateFile: function () { return 'vendor/sql-wasm.wasm'; } });
      db = new sql.Database(new Uint8Array(await file.files[0].arrayBuffer()));
      var meta = Object.fromEntries(rows(db, 'select key,value from meta').map(function (r) {
        var value = r.value; try { value = JSON.parse(value); } catch (e) {}
        return [r.key,value];
      }));
      var results = rows(db, `select driver,car,max(completed) laps,
        min(case when best_seconds>0 then best_seconds end) bestLapSeconds,
        max(position) observedPosition from session_samples
        where driver is not null and driver<>'' group by driver,car order by bestLapSeconds,driver`);
      results.forEach(function (r) { if (r.bestLapSeconds != null) r.bestLapSeconds = Math.round(r.bestLapSeconds * 1000) / 1000; });
      var damage = rows(db, `select coalesce(nullif(driver_key,''),driver) driver_key,
        max(driver) driver_name, part,
        sum(case when event in ('increase','baseline') and damage_pct between 20 and 100
          and coalesce(previous_pct,0)<20 then 1 else 0 end) damage_count,
        max(case when damage_pct between 20 and 100 then damage_pct end) worst_damage_pct
        from damage where part is not null and lower(part) not like '%tyre%'
          and lower(part) not like '%tire%'
        group by coalesce(nullif(driver_key,''),driver),part
        having damage_count>0 and worst_damage_pct between 20 and 100`);
      if (!results.length) throw Error('No driver timing samples found.');
      if (damage.length > 100000) throw Error('Damage summary exceeds the upload limit.');
      if (id !== loadId) return;
      recording = { results: results, damage: damage };
      var kind = String(meta.session_name || '').toLowerCase();
      session.value = kind.includes('qual') ? 'qualifying' : kind.includes('practice') ? 'practice' : kind.includes('sprint') ? 'sprint' : 'race';
      note.value = 'Recorded telemetry · ' + String(meta.track || '') + ' · ' + String(meta.session_name || '');
      status.textContent = results.length + ' drivers, ' + damage.length + ' damage summaries. Verify the race and session before saving.';
    } catch (e) { if (id === loadId) status.textContent = 'Could not read recording: ' + e.message; }
    finally { if (db) db.close(); ready(); }
  });
  save.addEventListener('click', async function () {
    var auth;
    try { auth = JSON.parse(localStorage.getItem('btg_session') || 'null'); } catch (e) {}
    if (!auth || !auth.token) { status.textContent = 'Log in as an admin on the dashboard first.'; return; }
    if (!recording || !race.value || !confirm('Replace the saved ' + session.value + ' recording for the selected race?')) return;
    save.disabled = true;
    try {
      var response = await fetch(endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'adminImportRecording', token: auth.token, raceId: Number(race.value),
          session: session.value, results: recording.results, damage: recording.damage, note: note.value, sourceName: filename }) });
      var result = await response.json();
      if (!response.ok || !result.ok) throw Error(result.error || 'Upload failed');
      status.textContent = 'Saved ' + result.results + ' drivers and ' + result.damage + ' damage entries.';
    } catch (e) { status.textContent = 'Upload failed: ' + e.message; }
    finally { ready(); }
  });
})();
