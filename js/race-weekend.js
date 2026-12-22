/* ═══════════════════════════════════════════════════════════════════════════
   BeTheGrid — Race Weekend
   Faithful vanilla-JS port of the TFGTools race-weekend UI, rewired to the
   BTG JSON data in Site/Data/. Attribution: UI by TFGTools (patreon.com/c/TFGTools).
   ═══════════════════════════════════════════════════════════════════════════ */

window.BTG = window.BTG || {};

(function() {
  'use strict';

  /* Resolve a raw team key/name to the CSV display name via the roster helper
     (e.g. "F2 MP" → "MP"). No-op when the roster isn't loaded yet. */
  function normTeam(v) {
    if (!v) return v;
    return (window.BTG && BTG.Roster && BTG.Roster.teamName) ? (BTG.Roster.teamName(v) || v) : v;
  }

  /* ── Track metadata (slug → {name, flag ISO2, tag}) ─────────────────────── */
  var TRACK_META = {
    austin:        { name: 'United States Grand Prix', flag: 'us', tag: 'TEX' },
    baku:          { name: 'Azerbaijan Grand Prix',    flag: 'az', tag: 'AZE' },
    downtown_core: { name: 'Downtown Grand Prix',      flag: 'us', tag: 'DWC' },
    imola:         { name: 'Emilia-Romagna Grand Prix', flag: 'it', tag: 'IMO' },
    jeddah:        { name: 'Saudi Arabian Grand Prix', flag: 'sa', tag: 'SAU' },
    las_vegas:     { name: 'Las Vegas Grand Prix',     flag: 'us', tag: 'LAS' },
    le_castellet:  { name: 'French Grand Prix',        flag: 'fr', tag: 'FRA' },
    lusail:        { name: 'Qatar Grand Prix',         flag: 'qa', tag: 'QAT' },
    melbourne:     { name: 'Australian Grand Prix',    flag: 'au', tag: 'AUS' },
    mexico_city:   { name: 'Mexico City Grand Prix',   flag: 'mx', tag: 'MEX' },
    miami_gardens: { name: 'Miami Grand Prix',         flag: 'us', tag: 'MIA' },
    mogyor_d:      { name: 'Hungarian Grand Prix',     flag: 'hu', tag: 'HUN' },
    monaco:        { name: 'Monaco Grand Prix',        flag: 'mc', tag: 'MCO' },
    montmel:       { name: 'Spanish Grand Prix',       flag: 'es', tag: 'ESP' },
    montreal:      { name: 'Canadian Grand Prix',      flag: 'ca', tag: 'CAN' },
    monza:         { name: 'Italian Grand Prix',       flag: 'it', tag: 'MNZ' },
    s_o_paulo:     { name: 'São Paulo Grand Prix',     flag: 'br', tag: 'BRA' },
    sakhir:        { name: 'Bahrain Grand Prix',       flag: 'bh', tag: 'BHR' },
    shanghai:      { name: 'Chinese Grand Prix',       flag: 'cn', tag: 'CHN' },
    silverstone:   { name: 'British Grand Prix',       flag: 'gb', tag: 'GBR' },
    spielberg:     { name: 'Austrian Grand Prix',      flag: 'at', tag: 'AUT' },
    stavelot:      { name: 'Belgian Grand Prix',       flag: 'be', tag: 'BEL' },
    suzuka:        { name: 'Japanese Grand Prix',      flag: 'jp', tag: 'JPN' },
    yas_island:    { name: 'Abu Dhabi Grand Prix',     flag: 'ae', tag: 'UAE' },
    zandvoort:     { name: 'Dutch Grand Prix',         flag: 'nl', tag: 'NED' }
  };
  function trackMeta(slug) {
    if (!slug) return { name: 'Grand Prix', flag: '', tag: '' };
    return TRACK_META[slug] || { name: slug.replace(/_/g, ' ') + ' Grand Prix', flag: '', tag: slug.slice(0, 3).toUpperCase() };
  }

  /* ── Driver nationality guess (reuse data-loader's list + extra) ────────── */
  var NATION_GUESS = {
    'Joshua Nathanial':'GBR','Eren Aygen':'TUR','Jack Harris':'GBR','Jack Tef':'GBR',
    'Mia Svensson':'SWE','Ryo Tanaka':'JPN','Carlos Ferro':'BRA','Afonso Cachinho':'POR',
    'Elena Voss':'GER','Dmitri Orlov':'RUS','Aiko Hashimoto':'JPN','Eetu Väisänen':'FIN',
    'Felix Brandt':'AUT','Priya Mehta':'IND','Luca Ferretti':'ITA','Robin Keisner':'AUT',
    'Marcus Webb':'AUS','Ingrid Larsen':'NOR','Tom Castillo':'MEX','Richard Hicks':'GBR',
    'Zara Nkosi':'RSA','Marco Reyes':'ESP','Kai Sorensen':'DEN','Wesley Vandesteene':'BEL',
    'Ben Oduya':'KEN','Layla Fontaine':'FRA','Lucas Koopman':'NED','Maikel Zwart':'NED',
    'Zhao Lei':'CHN','Jason Roy':'CAN','Philippe Verhaeren':'BEL','Quarter Kevu':'FIN',
    'Lukus Wright':'GBR','Michiii MaraDöner':'TUR','Julian Kondra':'AUT','Sarah Springfield':'USA',
    'Sam Fakt':'NED','Riley Swansson':'USA','George Konstantaras':'GRE','Paul Aron':'EST',
    'Lance Stroll':'CAN','Liam Dela Cruz':'USA'
  };
  function guessNation(name) { return NATION_GUESS[name] || '—'; }

  /* ── Helpers (ported line-for-line from TFG race-weekend) ───────────────── */
  function formatRaceTime(value) {
    if (!Number.isFinite(value) || value <= 0) return "—";
    var ms = Math.round(value * 1000);
    var h = Math.floor(ms / 3600000);
    var m = Math.floor((ms % 3600000) / 60000);
    var s = Math.floor((ms % 60000) / 1000);
    var millis = ms % 1000;
    if (h > 0) return h + ':' + pad2(m) + ':' + pad2(s) + '.' + pad3(millis);
    return m + ':' + pad2(s) + '.' + pad3(millis);
  }
  function pad2(n) { return String(n).padStart(2, '0'); }
  function pad3(n) { return String(n).padStart(3, '0'); }

  function formatGap(value) {
    var n = Number(value);
    if (!Number.isFinite(n)) return "—";
    if (n === 0) return "—";
    return "+" + n.toFixed(3);
  }

  function formatSeconds(value, digits) {
    var n = Number(value);
    if (!Number.isFinite(n) || n <= 0) return "—";
    return n.toFixed(digits || 3) + "s";
  }

  function formatGapToPole(poleTime, driverTime) {
    if (!Number.isFinite(poleTime) || !Number.isFinite(driverTime) || driverTime <= 0) return "—";
    var gap = driverTime - poleTime;
    // A lap faster than pole can only be a leftover time from another session
    // (see the session-aware quali load) — never label it as pole.
    if (gap < -0.0005) return "—";
    if (gap <= 0.0005) return "Pole";
    return "+" + gap.toFixed(3) + "s";
  }

  /* ── DSQ detection: a disqualified result is its own classification ────── */
  function rowIsDsq(x) {
    if (!x) return false;
    var s = String(x.status != null ? x.status : (x.finishStatus != null ? x.finishStatus : (x.FinishStatus || '')));
    var r = String(x.dnf_reason || '');
    return /dsq|disq|excluded/i.test(s) || /dsq|disq|excluded/i.test(r);
  }

  function posTone(pos, dnf, dsq) {
    if (dsq) return "text-red-200 bg-red-900/40 border-red-400/60";
    if (dnf) return "text-red-400 bg-red-500/10 border-red-500/20";
    if (Number(pos) === 1) return "text-yellow-300 bg-yellow-400/15 border-yellow-300/35";
    if (Number(pos) === 2) return "text-zinc-200 bg-zinc-300/12 border-zinc-300/25";
    if (Number(pos) === 3) return "text-orange-300 bg-orange-500/12 border-orange-300/25";
    if (Number(pos) <= 10) return "text-white bg-white/[0.04] border-white/[0.10]";
    return "text-muted-text bg-white/[0.02] border-white/[0.06]";
  }

  function podiumMedalStyle(pos) {
    if (pos === 1) return { rgb: "234 179 8", bg: "rgb(0 0 0 / 0.20)", border: "rgb(234 179 8 / 0.75)", text: "#fde68a" };
    if (pos === 2) return { rgb: "203 213 225", bg: "rgb(0 0 0 / 0.20)", border: "rgb(203 213 225 / 0.65)", text: "#e2e8f0" };
    return { rgb: "180 83 9", bg: "rgb(0 0 0 / 0.20)", border: "rgb(180 83 9 / 0.70)", text: "#fdba74" };
  }

  function driverDisplayName(driver, mode) {
    var full = (driver && driver.name) || "—";
    if (mode === "full") return full;
    var parts = full.split(/\s+/).filter(Boolean);
    return parts[parts.length - 1] || full;
  }

  /* Points tables. The league DB carries a configurable per-series schema
     (series_points: F1 race 25/18/…, XGT race 30/25/…, XGT sprint 14/12/…,
     F2 sprint 10/8/…), so build the lookup from the cache when it is present
     and only fall back to the F1 defaults for file-based data with no DB. */
  var DEFAULT_RACE_PTS = [25, 18, 15, 12, 10, 8, 6, 4, 2, 1];
  var DEFAULT_SPRINT_PTS = [8, 7, 6, 5, 4, 3, 2, 1];
  var ptsCache = {};   // series|session -> { position: points }

  function ptsTable(series, session) {
    var k = String(series || '') + '|' + session;
    if (ptsCache[k] !== undefined) return ptsCache[k];
    var table = null;
    try {
      var cache = window.BTG && BTG.DBCache && BTG.DBCache.data ? BTG.DBCache.data() : null;
      var rows = (cache && cache.series_points) || [];
      if (rows.length) {
        var want = String(series || state.activeSeries || '');
        table = {};
        rows.forEach(function (r) {
          if (String(r.series_id) !== want || String(r.session_type) !== session) return;
          table[Number(r.position)] = Number(r.points) || 0;
        });
        if (!Object.keys(table).length) table = null;
      }
    } catch (e) { table = null; }
    ptsCache[k] = table;
    return table;
  }

  /* Race-format scoring. XGT is not a single scale: the DB carries separate
     `series_points` tables per weekend format (sprint / double / major /
     flagship / race) and `races.format` names which one applies. Reading only
     the generic 'race' table under-scored every XGT double/major/flagship
     round (a flagship win is 60, not 30). A format with no table of its own
     ('Main') maps to 'race', so nothing changes for F1/F2/GT1 (no formats). */
  var FORMAT_SESSION = {
    sprint: 'sprint', double: 'double', major: 'major',
    flagship: 'flagship', main: 'race', race: 'race'
  };

  /** Session key that carries the points scale for the selected race. */
  var scoreSessionCache = {};   // series|raceId -> session key
  function scoringSession(base) {
    if (base !== 'race') return base;   // sprints always use the sprint table
    var race = state.selectedRace;
    var memo = String(state.activeSeries) + '|' + (race ? race.id : '');
    if (scoreSessionCache[memo]) return scoreSessionCache[memo];
    var fmt = '';
    try {
      var cache = window.BTG && BTG.DBCache && BTG.DBCache.data ? BTG.DBCache.data() : null;
      if (cache && race && race.cacheRace) {
        (cache.races || []).forEach(function (r) {
          if (String(r.race_id) === String(race.id)) fmt = String(r.format || '');
        });
      }
      if (!fmt && race && race.format) fmt = String(race.format);
    } catch (e) {}
    var key = fmt.trim().toLowerCase();
    var session = FORMAT_SESSION[key];
    var out = (session && ptsTable(state.activeSeries, session)) ? session : 'race';
    scoreSessionCache[memo] = out;
    return out;
  }

  function racePts(pos) {
    var t = ptsTable(state.activeSeries, scoringSession('race'));
    if (t && t[pos] != null) return t[pos];
    return DEFAULT_RACE_PTS[pos - 1] || 0;
  }
  function sprintPts(pos) {
    var t = ptsTable(state.activeSeries, scoringSession('sprint'));
    if (t && t[pos] != null) return t[pos];
    return DEFAULT_SPRINT_PTS[pos - 1] || 0;
  }

  /* ── State ──────────────────────────────────────────────────────────────── */
  var linkParams = new URLSearchParams(window.location.search);
  var linkedRound = Number(linkParams.get('round'));
  if (!Number.isInteger(linkedRound) || linkedRound < 1) linkedRound = null;

  var state = {
    seriesList: [], activeSeries: 'F1',
    seasons: [], activeSeason: null,
    races: [],            // [{id, slug, name, flag, tag, day, isSprintWeekend}]
    selectedRaceId: null,
    selectedRace: null,
    activeTab: 'race',    // practice | quali | grid | sprint-quali | sprint | sprint-grid | race
    raceResult: [],       // raw drivers from race json
    sprintResult: [],     // raw drivers from sprint json
    qualiQ1: [], qualiQ2: [], qualiQ3: [],
    sprintQualiQ1: [], sprintQualiQ2: [], sprintQualiQ3: [],
    practiceP1: [], practiceP2: [], practiceP3: [], practiceNote: '', recordingSessions: {}, recordingTeams: {},
    testingData: null,
    carMap: {},           // driverName → {car, className, team}
    prestigeMap: null,    // driver name → career prestige score (built from DB cache)
    formMap: null,        // driver name → avg finish over current+previous season
    racePoint: null,      // {seasonId, round, year} of the currently-viewed race
    loading: false
  };

  // Ignore responses for a previous series, season or race selection.
  var raceListRevision = 0, raceDataRevision = 0;

  /* Team color registry: teamName → {id, color}.
     Color source of truth = the DB public cache (same as teams.html/drivers);
     falls back to the legacy hardcoded list only when the DB cache has no
     entry for the team. */
  var teamRegistry = {};
  var teamNextId = 1;
  function dbTeamColorRgb(name) {
    var v = BTG.DBCache && BTG.DBCache.teamColorRgb ? BTG.DBCache.teamColorRgb(name) : '';
    if (v) return v;
    var team = BTG.teamByName(name);
    return team ? (team.color || '') : '';
  }
  function teamIdFor(name) {
    if (!name) return 0;
    if (teamRegistry[name]) return teamRegistry[name].id;
    var color = dbTeamColorRgb(name) || '113,113,130';
    var id = teamNextId++;
    teamRegistry[name] = { id: id, color: color };
    // Expose --team{id}-triplet for the row coloring, like TFG
    document.documentElement.style.setProperty('--team' + id + '-triplet', color.replace(/\s*,\s*/g, ', '));
    return id;
  }
  function teamColorRgb(name) {
    var t = teamRegistry[name];
    return t ? 'rgb(var(--team' + t.id + '-triplet))' : 'rgb(113 113 130)';
  }

  var appEl = null;
  var viewportWidth = typeof window !== 'undefined' ? window.innerWidth : 1400;

  /* ── Boot ───────────────────────────────────────────────────────────────── */
  function boot() {
    appEl = document.getElementById('rw-app');
    if (!appEl) return;

    appEl.addEventListener('click', function(e) {
      var button = e.target.closest('[data-rw-action]');
      if (!button || !appEl.contains(button)) return;
      var action = button.getAttribute('data-rw-action');
      var value = button.getAttribute('data-rw-value');
      if (action === 'series') BTG.RW.setSeries(value);
      else if (action === 'race') BTG.RW.selectRace(value);
      else if (action === 'tab') BTG.RW.setTab(value);
    });

    window.addEventListener('resize', function() {
      viewportWidth = window.innerWidth;
      if (state.selectedRaceId) render();
    });

    // Prefer the DB cache (Supabase) for series/season metadata so DB-backed
    // series (F2) show the right seasons; race data still comes from Data/
    // first, with the DB cache as the fallback in loadRaces().
    var dataInit = BTG.Data.init();
    var cacheInit = window.BTG.DBCache ? BTG.DBCache.init() : Promise.resolve(null);
    Promise.all([dataInit, cacheInit]).then(function(results) {
      var db = results[1];
      if (db && db.races && db.races.length) {
        BTG.Data.getSeriesList = BTG.DBCache.getSeriesList;
        BTG.Data.getSeasons = BTG.DBCache.getSeasons;
      }
      state.seriesList = BTG.Data.getSeriesList();
      var linkedSeries = linkParams.get('series');
      state.activeSeries = state.seriesList.some(function(s) { return s.id === linkedSeries; }) ? linkedSeries : (state.seriesList[0] ? state.seriesList[0].id : 'F1');
      state.seasons = BTG.Data.getSeasons(state.activeSeries);
      var linkedSeason = Number(linkParams.get('season'));
      state.activeSeason = state.seasons.indexOf(linkedSeason) >= 0 ? linkedSeason : (state.seasons[0] || 2024);
      render(); // render shell + selector immediately (keeps selector visible)
      loadRaces();
    }).catch(function() {
      appEl.innerHTML = '<div class="text-center text-sm text-muted-text py-10">No data available.</div>';
    });

    // Auto-discovery completes in the background — refresh the strip with the
    // freshly discovered data (preserving the current selection when possible).
    BTG.Data.onUpdate(function() {
      state.seriesList = BTG.Data.getSeriesList();
      if (state.seriesList.length && !state.seriesList.some(function(s){ return s.id === state.activeSeries; })) {
        state.activeSeries = state.seriesList[0].id;
      }
      state.seasons = BTG.Data.getSeasons(state.activeSeries);
      if (state.seasons.indexOf(state.activeSeason) === -1) state.activeSeason = state.seasons[0] || 2024;
      loadRaces();
    });
  }

  /** Enumerate the races for the active series+season from every available source. */
  async function loadRaces() {
    var revision = ++raceListRevision;
    ++raceDataRevision;
    var seriesId = state.activeSeries;
    var year = state.activeSeason;
    state.races = [];
    state.loading = true;
    render();

    try {
      // 1. Root manifest (F1-style race files), when present
      var manifest = BTG.dataManifest ? await BTG.dataManifest() : {};
      if (revision !== raceListRevision) return;
      var data = manifest[seriesId] && manifest[seriesId][String(year)];
      if (data && (data.races || data.sprints)) {
        var sprintFiles = (data.sprints || []).map(fileSlug);
        state.races = (data.races || []).map(function(f, i) {
          var slug = fileSlug(f);
          var meta = trackMeta(slug);
          return { id: slug, slug: slug, name: meta.name, flag: meta.flag, tag: meta.tag, day: i, isSprintWeekend: sprintFiles.indexOf(slug) >= 0 };
        });
      }

      // 2. No root manifest — discover "<year>/results_*_race.json" from the
      //    file list (per-season race results stored on disk).
      if (!state.races.length) {
        var files = await seriesFiles(seriesId);
        if (revision !== raceListRevision) return;
        var byYear = {};
        (files || []).forEach(function(f) {
          var parts = String(f).split('/');
          if (parts.length < 2) return;
          var y = Number(parts[0]);
          if (!y) return;
          if (!byYear[y]) byYear[y] = [];
          byYear[y].push(f);
        });
        if (byYear[year] && byYear[year].length) {
          state.races = racesFromFileList(byYear[year]);
        }
      }

      // 3. SeasonStatistics schedule — circuits.json lists the season's rounds
      if (!state.races.length) {
        var cRes = await fetch('Data/' + encodeURIComponent(seriesId) + '/circuits.json');
        if (revision !== raceListRevision) return;
        if (cRes.ok) {
          var seasonStats = await cRes.json();
          if (revision !== raceListRevision) return;
          if (seasonStats && seasonStats.season) buildScheduleFromSeason(seasonStats);
        }
      }

      // 4. AMS / Second Monitor files can also provide track names for the strip
      if (!state.races.length) {
        var smFiles = (await seriesFiles(seriesId)).filter(function(f) { return /\.xlsx\.json$/i.test(f); });
        if (revision !== raceListRevision) return;
        if (smFiles.length) {
          var amsRes = await fetch('Data/' + encodeURIComponent(seriesId) + '/' + smFiles[0]);
          if (revision !== raceListRevision) return;
          if (amsRes.ok) {
            var ams = await amsRes.json();
            if (revision !== raceListRevision) return;
            if (ams && ams.TrackInfo && ams.TrackInfo.TrackName) {
              var slug = String(ams.TrackInfo.TrackName).toLowerCase().replace(/[^a-z0-9]+/g, '_');
              var meta = trackMeta(slug);
              if (meta.name === 'Grand Prix') meta = { name: ams.TrackInfo.TrackName, flag: '', tag: slug.slice(0, 3).toUpperCase() };
              state.races.push({ id: slug, slug: slug, name: meta.name, flag: meta.flag, tag: meta.tag, day: 0, isSprintWeekend: false });
            }
          }
        }
      }

    } catch(e) {}

    // A failed optional file fetch must not skip the available DB cache.
    if (revision !== raceListRevision) return;
    if (!state.races.length && window.BTG.DBCache) {
      try {
        var cachedRaces = await cacheRacesFor(seriesId, year);
        if (revision !== raceListRevision) return;
        state.races = cachedRaces;
      } catch (e) {}
    }
    // XGT session files share a folder with the calendar. Use the calendar
    // for the race selector and mark the locally recorded rounds as complete.
    if (seriesId === 'XGT' && Number(year) === 2024 && window.BTG.DBCache) {
      try {
        var xgtCalendar = await cacheRacesFor(seriesId, year);
        if (revision !== raceListRevision) return;
        if (xgtCalendar.length) {
          state.races = xgtCalendar;
          state.races.forEach(function (race) {
            if (race.id === '168' || race.id === '169') race.hasResults = true;
            if (race.id === '169') {
              race.name = 'Dubai Grand Prix';
              race.flag = 'ae';
              race.tag = 'DXB';
            }
          });
        }
      } catch (e) {}
    }
    // XGT 2024 has a standalone Kyalami pre-season test in addition to the
    // championship round. Keep it as its own event so testing carries no points.
    if (seriesId === 'XGT' && Number(year) === 2024) {
      var kyalamiRaceIndex = state.races.findIndex(function (r) {
        return /kyalami/i.test(String(r.circuit || '') + ' ' + String(r.name || '') + ' ' + String(r.slug || ''));
      });
      if (kyalamiRaceIndex >= 0 && !state.races.some(function (r) { return r.preSeasonTesting; })) {
        var kyalami = state.races[kyalamiRaceIndex];
        state.races.splice(kyalamiRaceIndex, 0, {
          id: 'xgt-2024-preseason-kyalami',
          slug: 'preseason_kyalami',
          name: 'Kyalami Pre-Season Testing',
          flag: kyalami.flag || 'za',
          tag: 'TEST',
          day: kyalami.day,
          preSeasonTesting: true
        });
      }
    }
    if (revision === raceListRevision) finalizeRaceLoad();
  }

  /** Build the strip from a year's file list (files like "<year>/results_*_race.json"). */
  function racesFromFileList(yearFiles) {
    var raceFiles = (yearFiles || []).filter(function(f) { return /_race\.json$/i.test(f); });
    var sprintSlugs = (yearFiles || [])
      .filter(function(f) { return /_sprint\.json$/i.test(f); })
      .map(slugFromFile);
    return raceFiles.map(function(f, i) {
      var slug = slugFromFile(f);
      var meta = trackMeta(slug);
      return { id: slug, slug: slug, name: meta.name, flag: meta.flag, tag: meta.tag, day: i, isSprintWeekend: sprintSlugs.indexOf(slug) >= 0 };
    });
  }

  /** Slug from a possibly year-prefixed file path ("2026/results_suzuka_2026_race.json"). */
  function slugFromFile(f) {
    var name = String(f).split('/').pop();
    return fileSlug(name);
  }

  function buildScheduleFromSeason(seasonStats) {
    // RLT SeasonStatistics may include an explicit rounds/schedule; if not, we
    // at least register the season so the strip can still be navigated.
    try {
      var schedule = seasonStats.season.schedule || seasonStats.seasonStatistics && seasonStats.seasonStatistics.schedule;
      if (schedule && schedule.length) {
        schedule.forEach(function(round, i) {
          var track = round.trackName || (round.track && round.track.trackName) || (round.event && round.event.track && round.event.track.trackName);
          if (!track) return;
          var slug = String(track).toLowerCase().replace(/[^a-z0-9]+/g, '_');
          var meta = trackMeta(slug);
          if (meta.name === 'Grand Prix') meta = { name: track, flag: '', tag: slug.slice(0, 3).toUpperCase() };
          state.races.push({ id: slug, slug: slug, name: meta.name, flag: meta.flag, tag: meta.tag, day: i, isSprintWeekend: false });
        });
      }
    } catch(e) {}
  }

  /** Get the active series' file list from the Node server, falling back to
   *  the cache (which exists on static hosting like GitHub Pages). */
  function seriesFiles(seriesId) {
    seriesId = seriesId || state.activeSeries;
    return (BTG.apiSeriesFiles ? BTG.apiSeriesFiles(seriesId) : Promise.resolve(null))
      .then(function(files) {
        return (files === null) ? (BTG.Data.getSeriesFiles(seriesId) || []) : files;
      });
  }

  function finalizeRaceLoad() {
    if (linkedRound && state.races.length) {
      var rounds = state.races.filter(function (r) { return !r.preSeasonTesting; });
      if (rounds[linkedRound - 1]) state.selectedRaceId = rounds[linkedRound - 1].id;
      linkedRound = null;
    }
    var completed = state.races;
    if (!state.selectedRaceId || !state.races.some(function(r) { return r.id === state.selectedRaceId; })) {
      // Default to the most recent race that actually has data; otherwise the
      // most recent round in the calendar.
      var withData = completed.filter(function (r) { return r.hasResults; });
      var pickList = withData.length ? withData : completed;
      state.selectedRace = pickList[pickList.length - 1] || null;
      state.selectedRaceId = state.selectedRace ? state.selectedRace.id : null;
    } else {
      state.selectedRace = state.races.filter(function(r) { return r.id === state.selectedRaceId; })[0] || null;
    }
    if (state.selectedRace) loadSelectedRaceData();
    else { state.loading = false; render(); }
  }

  /* ── DB cache race data (Supabase) — F2 results/sprints → TFG-style rows ── */
  function cacheTeamNameMap(cache, season) {
    var m = {};
    // Per-season team names come from "Team Identity" (Short Name / Full Name),
    // keyed by team_id + Season. Fall back to the Teams table team_name.
    (cache && cache.team_identity || []).forEach(function (t) {
      if (season != null && String(t.Season) !== String(season)) return;
      var id = t.team_id != null ? String(t.team_id) : '';
      if (!id) return;
      var n = t['Short Name'] || t['Full Name'] || '';
      if (n) m[id] = String(n);
    });
    (cache && cache.teams || []).forEach(function (t) {
      var id = String(t.team_id);
      if (!m[id]) m[id] = t.team_name || t.team_key || '';
    });
    return m;
  }
  function cacheTimeToSeconds(v) {
    if (v == null) return 0;
    var s = String(v).trim();
    if (!s || s.indexOf('+') === 0) return 0;
    var parts = s.split(':');
    if (parts.length >= 2) {
      var h = Number(parts[0]), m = Number(parts[1]), sec = Number(parts[2] || '0');
      if (Number.isFinite(h) && Number.isFinite(m) && Number.isFinite(sec)) return h * 3600 + m * 60 + sec;
    }
    var n = Number(s);
    return Number.isFinite(n) ? n : 0;
  }
  function rowFromCacheResult(r, teamNameOf) {
    var pos = Number(r.finish_position || 0);
    var grid = Number(r.grid_position || 0);
    var dsq = rowIsDsq(r);
    var dnf = !dsq && (!!r.dnf || /dnf|dns|retired/i.test(String(r.status || '')));
    var fl = Number(r.fastest_lap_seconds || 0);
    var laps = Number(r.laps || 0);
    var finishTime = cacheTimeToSeconds(r.time_or_gap);
    var overtakes = null;
    if (r.successful_overtakes != null || r.failed_overtakes != null) {
      overtakes = Number(r.successful_overtakes || 0) + Number(r.failed_overtakes || 0);
    }
    var teamName = teamNameOf(r.team_id) || String(r.entry_key || '').replace(/^F2\s*/i, '');
    // Register the team in the color registry (DB-backed) so team cells render
    // the correct colour, exactly like every other row source.
    var teamId = teamIdFor(teamName || 'Privateer');
    var rowPoints = Number(r.points || 0) + Number(r.bonus_points || 0);
    return {
      driverId: r.driver_name || '',
      pitDriverDbId: r.driver_id != null ? r.driver_id : null,
      teamName: teamName,
      teamId: teamId,
      TeamID: teamId,
      finishingPos: pos,
      startingPos: grid,
      fastestLap: fl,
      points: rowPoints,
      finishPoints: Number(r.points || 0),
      bonusPoints: Number(r.bonus_points || 0),
      dnf: dnf,
      dsq: dsq,
      laps: laps,
      finishTime: finishTime,
      pitStops: Number(r.pit_stops || 0),
      pitTotal: Number(r.total_pit_time_seconds || 0),
      pitBest: Number(r.fastest_pit_time_seconds || 0),
      overtakes: overtakes,
      positionsGained: grid > 0 && pos > 0 && pos < 99 ? grid - pos : null,
      avgLap: laps > 0 && finishTime > 0 ? finishTime / laps : 0
    };
  }
  function applyCachePitStopDetails(rows, cache, raceId) {
    var details = (cache && cache.race_pit_stops || []).filter(function (stop) {
      return String(stop.race_id) === String(raceId);
    });
    // Keep the race_results summaries only when this race has no detailed pit
    // stop rows at all. If details exist, they are authoritative for count,
    // total time and fastest stop; race_results.pit_stops is not reliable.
    if (!details.length) return rows;

    var byDriverId = Object.create(null);
    var byDriverName = Object.create(null);
    function add(map, key, stop) {
      if (key == null || key === '') return;
      key = String(key);
      var item = map[key] || (map[key] = { count: 0, total: 0, best: 0 });
      item.count++;
      var time = Number(stop.stop_time_seconds);
      if (Number.isFinite(time) && time > 0) {
        item.total += time;
        if (!item.best || time < item.best) item.best = time;
      }
    }
    details.forEach(function (stop) {
      add(byDriverId, stop.driver_id, stop);
      var name = String(stop.driver_name || '').trim().toLowerCase();
      if (name) add(byDriverName, name, stop);
    });

    rows.forEach(function (row) {
      var name = String(row.driverId || '').trim().toLowerCase();
      var item = row.pitDriverDbId != null ? byDriverId[String(row.pitDriverDbId)] : null;
      if (!item && name) item = byDriverName[name];
      // A race with detailed rows treats a missing driver entry as zero stops.
      row.pitStops = item ? item.count : 0;
      if (item) {
        row.pitTotal = item.total;
        row.pitBest = item.best;
      } else {
        row.pitTotal = 0;
        row.pitBest = 0;
      }
      delete row.pitDriverDbId;
    });
    return rows;
  }
  function rowFromCacheSprint(s, teamNameOf) {
    var pos = Number(s.finish_position || 0);
    var grid = Number(s.grid_position || 0);
    var dsq = rowIsDsq(s);
    var teamName = teamNameOf(s.team_id) || '';
    var teamId = teamIdFor(teamName || 'Privateer');
    return {
      driverId: s.driver_name || '',
      teamName: teamName,
      teamId: teamId,
      TeamID: teamId,
      finishingPos: pos,
      startingPos: grid,
      fastestLap: Number(s.fastest_lap_seconds || 0),
      points: Number(s.points || 0) + Number(s.bonus_points || 0),
      finishPoints: Number(s.points || 0),
      bonusPoints: Number(s.bonus_points || 0),
      dnf: !dsq && (!!s.dnf || /dnf|dns|retired/i.test(String(s.status || ''))),
      dsq: dsq,
      finishTime: 0,
      positionsGained: grid > 0 && pos > 0 && pos < 99 ? grid - pos : null
    };
  }
  async function cacheRacesFor(seriesId, year) {
    var cache = await BTG.DBCache.init();
    if (!cache || !cache.races) return [];
    var seasonRows = (cache.race_seasons || []).filter(function (s) { return String(s.series_id) === String(seriesId); });
    var sid = null;
    seasonRows.forEach(function (s) { if (Number(s.year) === Number(year)) sid = String(s.season_id); });
    if (sid == null) return [];
    var out = [];
    (cache.races || []).filter(function (r) { return String(r.season_id) === sid; })
      .slice().sort(function (a, b) { return Number(a.round_number) - Number(b.round_number); })
      .forEach(function (r, i) {
        var circuit = String(r.circuit || r.name || '');
        var c = (window.BTG && BTG.circuitBySlug) ? BTG.circuitBySlug(circuit) : null;
        var name = c ? BTG.gpNameFor(circuit) : circuit.replace(/([a-z])([A-Z])/g, '$1 $2');
        var hasResults = (cache.race_results || []).some(function (x) { return String(x.race_id) === String(r.race_id); })
          || (cache.race_sprints || []).some(function (x) { return String(x.race_id) === String(r.race_id); });
        out.push({
          id: String(r.race_id),
          slug: String(r.race_id),
          name: name,
          circuit: circuit,
          flag: c ? c.flag : '',
          tag: (c && c.img) ? c.img.slice(0, 3).toUpperCase() : circuit.slice(0, 3).toUpperCase(),
          day: i,
          // `format` picks the points scale for series with per-format tables
          // (XGT: double / major / flagship / sprint).
          format: String(r.format || ''),
          isSprintWeekend: (cache.race_sprints || []).some(function (x) { return String(x.race_id) === String(r.race_id); }) || /sprint/i.test(String(r.weekend_type)),
          cacheRace: true,
          hasResults: hasResults
        });
      });
    return out;
  }
  async function loadCacheRaceData(raceId, revision) {
    var cache = await BTG.DBCache.init();
    if (revision !== raceDataRevision) return;
    state.racePoint = cacheRacePoint(cache, raceId);
    state.prestigeMap = buildPrestigeMap(cache, state.racePoint);
    state.formMap = buildFormMap(cache, state.racePoint);
    state.raceResult = [];
    state.sprintResult = [];
    state.qualiQ1 = []; state.qualiQ2 = []; state.qualiQ3 = [];
    state.sprintQualiQ1 = []; state.sprintQualiQ2 = []; state.sprintQualiQ3 = [];
    state.practiceP1 = []; state.practiceP2 = []; state.practiceP3 = [];
    state.practiceNote = '';
    state.practiceNote = '';
    state.recordingSessions = {};
    if (!cache) return;
    state.recordingTeams = {};
    (cache.driver_cars || []).filter(function (c) {
      return c.series === state.activeSeries && Number(c.from_year) <= Number(state.activeSeason) &&
        (c.till_year == null || Number(c.till_year) >= Number(state.activeSeason));
    }).forEach(function (c) { state.recordingTeams[c.driver_name] = c.team_name; });

    var teamNames = cacheTeamNameMap(cache, state.activeSeason);
    var teamNameOf = function (id) { return teamNames[String(id)] || ''; };
    state.raceResult = (cache.race_results || []).filter(function (r) { return String(r.race_id) === String(raceId); })
      .map(function (r) { return rowFromCacheResult(r, teamNameOf); })
      .sort(function (a, b) { return (a.finishingPos || 99) - (b.finishingPos || 99); });
    applyCachePitStopDetails(state.raceResult, cache, raceId);
    state.sprintResult = (cache.race_sprints || []).filter(function (s) { return String(s.race_id) === String(raceId); })
      .map(function (s) { return rowFromCacheSprint(s, teamNameOf); })
      .sort(function (a, b) { return (a.finishingPos || 99) - (b.finishingPos || 99); });
    state.qualiQ1 = []; state.qualiQ2 = []; state.qualiQ3 = [];
    // League export: one row per driver, all three times on it; `session` is the
    // most recent session the driver reached (Q1/Q2/Q3) — that is the session
    // the grids and the "Gap to Pole" column must be built from.
    //
    // A row can also carry a leftover time for a session the driver never took
    // part in (stale data from another qualifying run). Those must be ignored:
    // a Q2-eliminated driver holding a stray Q3 time would otherwise be
    // measured against the Q3 pole and show a nonsense negative gap.
    var quals = (cache.race_qualifying || []).filter(function (q) { return String(q.race_id) === String(raceId); });
    var makeQualRow = function (q, time) {
      return {
        DriverID: q.driver_name || '',
        teamName: teamNameOf(q.team_id) || '',
        TeamID: teamIdFor(teamNameOf(q.team_id) || 'Privateer'),
        FinishingPos: q.position != null ? Number(q.position) : 0,
        FastestLap: time != null ? Number(time) : 0,
        Laps: 0
      };
    };
    // Last session reached: the `session` label, else the latest session with a
    // time (AMS/legacy exports don't always carry the label).
    var qualSessionRank = function (q) {
      var s = String(q.session == null ? '' : q.session).trim().toUpperCase();
      if (s === 'Q3' || s === '3') return 3;
      if (s === 'Q2' || s === '2') return 2;
      if (s === 'Q1' || s === '1') return 1;
      if (Number(q.q3_time_seconds) > 0) return 3;
      if (Number(q.q2_time_seconds) > 0) return 2;
      return 1;
    };
    quals.forEach(function (q) {
      var last = qualSessionRank(q);
      var t1 = Number(q.q1_time_seconds), t2 = Number(q.q2_time_seconds), t3 = Number(q.q3_time_seconds);
      if (last >= 1 && t1 > 0) state.qualiQ1.push(makeQualRow(q, q.q1_time_seconds));
      if (last >= 2 && t2 > 0) state.qualiQ2.push(makeQualRow(q, q.q2_time_seconds));
      if (last >= 3 && t3 > 0) state.qualiQ3.push(makeQualRow(q, q.q3_time_seconds));
    });
    // Practice sessions (1/2/3) — one row per driver per session from race_practice.
    state.practiceP1 = []; state.practiceP2 = []; state.practiceP3 = [];
    (cache.race_practice || []).filter(function (p) { return String(p.race_id) === String(raceId); })
      .forEach(function (p) {
        var row = {
          DriverID: p.driver_name || '',
          teamName: teamNameOf(p.team_id) || '',
          carName: null,
          TeamID: teamIdFor(teamNameOf(p.team_id) || 'Privateer'),
          FastestLap: p.best_lap_seconds != null ? Number(p.best_lap_seconds) : 0,
          Laps: p.laps != null ? Number(p.laps) : 0,
          FinishingPos: p.position != null ? Number(p.position) : 0
        };
        var sess = p.practice_session != null ? Number(p.practice_session) : 1;
        if (sess === 1) state.practiceP1.push(row);
        else if (sess === 2) state.practiceP2.push(row);
        else state.practiceP3.push(row);
      });
    // Recorded XGT practice is separate from the pre-season test.
    if (state.activeSeries === 'XGT' && Number(state.activeSeason) === 2024 &&
        String(raceId) === '168' && !state.practiceP1.length && !state.practiceP2.length && !state.practiceP3.length) {
      try {
        var response = await fetch('Data/XGT/2024/practice_kyalami.json');
        var practice = response.ok ? await response.json() : null;
        if (revision !== raceDataRevision) return;
        if (practice && String(practice.raceId) === String(raceId)) {
          state.recordingSessions.practice = practice;
          state.practiceNote = practice.note || '';
          state.practiceP1 = (practice.results || []).filter(function (r) { return r.bestLapSeconds > 0; })
            .map(function (r) {
              return { DriverID: r.driver, carName: r.car, teamName: '', FastestLap: r.bestLapSeconds, Laps: r.laps || 0 };
            });
        }
      } catch (e) {}
    }
    if (state.activeSeries === 'XGT' && Number(state.activeSeason) === 2024 && String(raceId) === '168') {
      try {
        var raceResponse = await fetch('Data/XGT/2024/race_kyalami.json');
        var raceData = raceResponse.ok ? await raceResponse.json() : null;
        if (revision !== raceDataRevision) return;
        if (raceData) state.recordingSessions.race = raceData;
      } catch (e) {}
      try {
        var qResponse = await fetch('Data/XGT/2024/qualifying_kyalami.json');
        var qData = qResponse.ok ? await qResponse.json() : null;
        if (revision !== raceDataRevision) return;
        if (qData) state.recordingSessions.qualifying = qData;
      } catch (e) {}
    }
    if (state.activeSeries === 'XGT' && Number(state.activeSeason) === 2024 && String(raceId) === '169') {
      try {
        var dubaiPracticeResponse = await fetch('Data/XGT/2024/practice_dubai.json');
        var dubaiPractice = dubaiPracticeResponse.ok ? await dubaiPracticeResponse.json() : null;
        if (revision !== raceDataRevision) return;
        if (dubaiPractice && String(dubaiPractice.raceId) === String(raceId)) {
          state.recordingSessions.practice = dubaiPractice;
          state.practiceNote = dubaiPractice.note || '';
          state.practiceP1 = (dubaiPractice.results || []).filter(function (r) { return r.bestLapSeconds > 0; })
            .map(function (r) { return { DriverID: r.driver, carName: r.car, teamName: '', FastestLap: r.bestLapSeconds, Laps: r.laps || 0 }; });
        }
      } catch (e) {}
      try {
        var dubaiRaceResponse = await fetch('Data/XGT/2024/race_dubai.json');
        var dubaiRace = dubaiRaceResponse.ok ? await dubaiRaceResponse.json() : null;
        if (revision !== raceDataRevision) return;
        if (dubaiRace && String(dubaiRace.raceId) === String(raceId)) state.recordingSessions.race = dubaiRace;
      } catch (e) {}
      try {
        var dubaiQualifyingResponse = await fetch('Data/XGT/2024/qualifying_dubai.json');
        var dubaiQualifying = dubaiQualifyingResponse.ok ? await dubaiQualifyingResponse.json() : null;
        if (revision !== raceDataRevision) return;
        if (dubaiQualifying && String(dubaiQualifying.raceId) === String(raceId)) state.recordingSessions.qualifying = dubaiQualifying;
      } catch (e) {}
    }
    try {
      var liveResponse = await fetch('https://jocmjietuviegelluiev.supabase.co/functions/v1/api', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'recordingResults', raceId: Number(raceId) })
      });
      var liveData = liveResponse.ok ? await liveResponse.json() : null;
      if (revision !== raceDataRevision) return;
      (liveData && liveData.sessions || []).forEach(function (s) {
        if (String(raceId) === '169' && s.session_type === 'race' && state.recordingSessions.race) return;
        state.recordingSessions[s.session_type] = s;
        if (s.session_type === 'practice') {
          state.practiceNote = s.note || '';
          state.practiceP1 = (s.results || []).filter(function (r) { return r.bestLapSeconds > 0; })
            .map(function (r) { return { DriverID: r.driver, carName: r.car, teamName: '', FastestLap: r.bestLapSeconds, Laps: r.laps || 0 }; });
          state.practiceP2 = []; state.practiceP3 = [];
        }
      });
    } catch (e) {}
    if (revision !== raceDataRevision) return;
    if (state.recordingSessions.race) state.raceResult = recordedRaceRows(state.recordingSessions.race);
    if (state.recordingSessions.qualifying) {
      state.qualiQ1 = recordedQualifyingRows(state.recordingSessions.qualifying);
      state.qualiQ2 = []; state.qualiQ3 = [];
    }
  }

  function fileSlug(file) {
    return String(file)
      .replace(/^results_/, '')
      .replace(/_\d{4}_(race|sprint)\.json$/, '');
  }

  function raceFileUrl(slug, session) {
    return 'Data/' + encodeURIComponent(state.activeSeries) + '/' + state.activeSeason + '/results_' + slug + '_' + state.activeSeason + '_' + session + '.json';
  }

  /** Load race data from every source available (RLT race/event + AMS). */
  function loadSelectedRaceData() {
    var revision = ++raceDataRevision;
    if (!state.selectedRace) { render(); return; }
    var slug = state.selectedRace.slug;
    state.loading = true;
    render();

    if (state.selectedRace.preSeasonTesting) {
      state.racePoint = null;
      state.testingData = null;
      fetch('Data/XGT/2024/preseason_kyalami.json')
        .then(function (r) { return r.ok ? r.json() : null; })
        .then(function (data) {
          if (revision !== raceDataRevision) return;
          state.testingData = data;
          state.loading = false;
          render();
        })
        .catch(function () {
          if (revision !== raceDataRevision) return;
          state.loading = false;
          render();
        });
      return;
    }

    // DB-cache race (F2 and friends): read results/sprints straight from the
    // Supabase public cache instead of the Data/ folder.
    if (state.selectedRace.cacheRace) {
      loadCacheRaceData(state.selectedRace.id, revision).then(function () {
        if (revision !== raceDataRevision) return;
        state.loading = false;
        render();
      });
      return;
    }

    // 1. F1-style race file
    var racePromise = fetch(raceFileUrl(slug, 'race')).then(function(r) { return r.ok ? r.json() : null; }).catch(function() { return null; });
    // 2. sprint file
    var sprintPromise = state.selectedRace.isSprintWeekend
      ? fetch(raceFileUrl(slug, 'sprint')).then(function(r) { return r.ok ? r.json() : null; }).catch(function() { return null; })
      : Promise.resolve(null);
    // 3. RLT event/race exports in the series folder
    var rltPromise = loadRltForRace(slug);
    // 4. AMS Second Monitor files (cars, teamless fallback, class)
    var amsPromise = loadAmsForRace(slug);

    Promise.all([racePromise, sprintPromise, rltPromise, amsPromise]).then(function(results) {
      if (revision !== raceDataRevision) return;
      var race = results[0];
      var sprint = results[1];
      var rlt = results[2];   // {raceRows, qualiRows} from RLT exports
      var ams = results[3];   // {raceRows, qualiRows, carMap}

      state.raceResult = [];
      state.sprintResult = [];
      state.qualiQ1 = []; state.qualiQ2 = []; state.qualiQ3 = [];
      state.sprintQualiQ1 = []; state.sprintQualiQ2 = []; state.sprintQualiQ3 = [];
      state.practiceP1 = []; state.practiceP2 = []; state.practiceP3 = [];

      // Prefer RLT/AMS structured sessions; fall back to the F1-style race file.
      if (ams && ams.raceRows.length) {
        state.raceResult = ams.raceRows;
      } else if (rlt && rlt.raceRows.length) {
        state.raceResult = rlt.raceRows;
      } else if (race && race.Drivers) {
        state.raceResult = race.Drivers;
      }

      if (ams && ams.qualiRows.length) {
        state.qualiQ1 = ams.qualiRows; // Second Monitor quali has no Q1/Q2/Q3 split — treat as one grid
      } else if (rlt && rlt.qualiRows.length) {
        state.qualiQ3 = rlt.qualiRows;
      }

      if (sprint && sprint.Drivers) state.sprintResult = sprint.Drivers;
      state.carMap = (ams && ams.carMap) || {};

      state.loading = false;
      render();
    });
  }

  /** Load RLT event/race exports for the selected track. */
  function loadRltForRace(slug) {
    var out = { raceRows: [], qualiRows: [] };
    return seriesFiles()
      .then(function(files) {
        var eventFiles = (files || []).filter(function(f) { return /(_event_|_race_)\.json$/i.test(f) && !/xlsx\.json$/i.test(f); });
        var loads = eventFiles.map(function(f) {
          return fetch('Data/' + encodeURIComponent(state.activeSeries) + '/' + f).then(function(r) { return r.ok ? r.json() : null; }).catch(function() { return null; });
        });
        return Promise.all(loads);
      })
      .then(function(ms) {
        (ms || []).forEach(function(m) {
          if (!m) return;
          var sessions = m.sessions || (m.session ? [m.session] : []);
          sessions.forEach(function(sess) {
            var type = sess.sessionInfo && sess.sessionInfo.sessionType;
            var track = (m.event && m.event.track && m.event.track.trackName) || null;
            if (track && slugify(track) !== slug) return;
            (sess.drivers || []).forEach(function(row) {
              var converted = rowFromRlt(row);
              if (/Qual/i.test(type)) out.qualiRows.push(converted);
              else if (/Race/i.test(type)) out.raceRows.push(converted);
            });
          });
        });
        out.raceRows.sort(function(a, b) { return (a.finishingPos || 99) - (b.finishingPos || 99); });
        out.qualiRows.sort(function(a, b) { return (a.finishingPos || 99) - (b.finishingPos || 99); });
        return out;
      })
      .catch(function() { return out; });
  }

  /** Load AMS / Second Monitor files for the selected track (cars + results). */
  function loadAmsForRace(slug) {
    var out = { raceRows: [], qualiRows: [], carMap: {} };
    return seriesFiles()
      .then(function(files) {
        var smFiles = (files || []).filter(function(f) { return /\.xlsx\.json$/i.test(f); });
        var loads = smFiles.map(function(f) {
          return fetch('Data/' + encodeURIComponent(state.activeSeries) + '/' + f).then(function(r) { return r.ok ? r.json() : null; }).catch(function() { return null; });
        });
        return Promise.all(loads);
      })
      .then(function(ms) {
        (ms || []).forEach(function(m) {
          if (!m || !m.Drivers) return;
          var track = m.TrackInfo && m.TrackInfo.TrackName;
          if (track && slugify(track) !== slug) return;
          var sType = m.SessionType || '';
          var isMultiClass = !!m.IsMultiClass;
          (m.Drivers || []).forEach(function(row) {
            if (row.CarName) out.carMap[row.DriverLongName] = { car: row.CarName, className: isMultiClass ? (row.ClassName || '') : '', team: row.TeamName || '' };
            var converted = rowFromAms(row, isMultiClass);
            if (/Race/i.test(sType)) out.raceRows.push(converted);
            else if (/Qual/i.test(sType)) out.qualiRows.push(converted);
          });
        });
        out.raceRows.sort(function(a, b) { return (a.finishingPos || 99) - (b.finishingPos || 99); });
        out.qualiRows.sort(function(a, b) { return (a.finishingPos || 99) - (b.finishingPos || 99); });
        return out;
      })
      .catch(function() { return out; });
  }

  function slugify(s) { return String(s).toLowerCase().replace(/[^a-z0-9]+/g, '_'); }

  /* ── Raw BTG driver → TFG-style row ─────────────────────────────────────── */
  function rowFromBtgDriver(entry, isSprint) {
    var name = entry.Driver && entry.Driver.Name;
    var teamName = entry.Team && entry.Team.Name;
    var pos = Number(entry.Position || 0);
    var grid = Number(entry.GridPosition || 0);
    var dsq = rowIsDsq(entry);
    var dnf = !dsq && ((entry.Status || '').toLowerCase().indexOf('dnf') >= 0 || pos >= 99);
    var timeMs = Number(entry.TimeInt || 0);   // milliseconds
    var gapMs = Number(entry.GapInt || 0);
    var flMs = Number(entry.FastestLapTimeInt || 0);
    var laps = Number(entry.LapsCount || 0);
    var teamId = teamIdFor(teamName);
    return {
      DriverID: name,
      TeamID: teamId,
      teamName: teamName,
      FinishingPos: pos,
      StartingPos: grid,
      GridPosition: grid,
      dnf: dnf,
      dsq: dsq,
      Laps: laps,
      Time: timeMs / 1000,            // seconds (for formatRaceTime)
      RaceTime: timeMs / 1000,
      FastestLap: flMs / 1000,        // seconds
      Points: isSprint ? sprintPts(pos) : racePts(pos),
      points: isSprint ? sprintPts(pos) : racePts(pos),
      driverId: name,
      teamId: teamId,
      finishingPos: pos,
      startingPos: grid,
      fastestLap: flMs / 1000,
      avgLap: laps > 0 && timeMs > 0 ? (timeMs / laps) / 1000 : 0,
      finishTime: timeMs / 1000,
      gapToNext: null,
      pitStops: 0,
      pitTotal: 0,
      pitBest: 0,
      overtakes: null,
      positionsGained: grid > 0 && pos > 0 && pos < 99 ? grid - pos : null,
      recentPerformance: null,
      DNF: dnf ? 1 : 0,
      PolePositionPoints: 0
    };
  }

  /* ── RLT session row → TFG-style row ───────────────────────────────────── */
  function rowFromRlt(row) {
    var name = row.driverName;
    var teamName = normTeam(row.teamName || (row.teamInfo && row.teamInfo.fullName) || null);
    var car = (row.teamInfo && row.teamInfo.car) || null;
    var pos = Number(row.position || 0);
    var grid = Number(row.gridPosition || 0);
    var status = row.status || row.finishStatus || '';
    var dsq = rowIsDsq(row);
    var dnf = !dsq && /dnf|retired|ret|dns/i.test(status);
    var laps = Number(row.lapsCompleted || 0);
    var timeMs = Number(row.totalTimeMs || 0);
    var flMs = Number(row.fastestLapTimeMs || 0);
    var teamId = teamIdFor(teamName || car || 'Privateer');
    return {
      DriverID: name,
      TeamID: teamId,
      teamName: teamName || car || 'Privateer',
      carName: car,
      FinishingPos: pos,
      StartingPos: grid,
      GridPosition: grid,
      dnf: dnf,
      dsq: dsq,
      Laps: laps,
      Time: timeMs / 1000,
      RaceTime: timeMs / 1000,
      FastestLap: flMs / 1000,
      Points: Number(row.driverPoints || row.points || 0) || racePts(pos),
      points: Number(row.driverPoints || row.points || 0) || racePts(pos),
      driverId: name,
      teamId: teamId,
      finishingPos: pos,
      startingPos: grid,
      fastestLap: flMs / 1000,
      avgLap: laps > 0 && timeMs > 0 ? (timeMs / laps) / 1000 : 0,
      finishTime: timeMs / 1000,
      gapToNext: null,
      pitStops: 0, pitTotal: 0, pitBest: 0,
      overtakes: null,
      positionsGained: grid > 0 && pos > 0 && pos < 99 ? grid - pos : null,
      recentPerformance: null,
      DNF: dnf ? 1 : 0,
      PolePositionPoints: 0
    };
  }

  /* ── Second Monitor (AMS) row → TFG-style row ──────────────────────────── */
  function rowFromAms(row, isMultiClass) {
    var name = row.DriverLongName || row.DriverId || row.DriverName;
    var car = row.CarName || '';
    // RLT/AMS can carry real team names (GT3/GT4, new series). Keep the real team
    // if present; otherwise leave teamName empty so car fallbacks kick in.
    var teamName = normTeam(row.TeamName && row.TeamName.trim() ? row.TeamName.trim() : '');
    var pos = Number(row.FinishingPosition || 0);
    var grid = Number(row.InitialPosition || row.GridPosition || 0);
    var status = row.FinishStatus || '';
    var dsq = rowIsDsq(row);
    var dnf = !dsq && /dnf|dns|retired|ret/i.test(status);
    var laps = Number(row.TotalLaps || 0);
    // AMS provides per-lap times + sectors. Derive total time, best lap, median pace.
    var totalMs = 0, bestLapMs = 0, validLapsMs = [];
    var s1s = [], s2s = [], s3s = [];
    var entryLaps = [], exitLaps = [];
    (row.Laps || []).forEach(function(lap) {
      var lt = lapTimeToMs(lap.LapTime);
      if (lt > 0) totalMs += lt;
      if (lap.IsPitEntryLap) entryLaps.push(lap);
      if (lap.IsPitExitLap) exitLaps.push(lap);
      if (lap.IsPitLap && lt > 0) {
        // pit lap — skip from pace/typical calculations
      } else if (lap.IsValid && lt > 0) {
        validLapsMs.push(lt);
        if (bestLapMs === 0 || lt < bestLapMs) bestLapMs = lt;
        if (lap.Sector1) s1s.push(lapTimeToMs(lap.Sector1));
        if (lap.Sector2) s2s.push(lapTimeToMs(lap.Sector2));
        if (lap.Sector3) s3s.push(lapTimeToMs(lap.Sector3));
      }
    });
    // Pit time lost, sector-accurate:
    //   • pit-entry lap → time lost is in Sector 3 (pit entry + stop)
    //   • pit-exit  lap → time lost is in Sector 1 (pit exit)
    // Compare each to the driver's median sector time, sum the loss, then keep
    // ~70% (remove ~30%) of the raw measure for the most accurate pit loss.
    var avgS1 = s1s.length ? median(s1s) : 0;
    var avgS3 = s3s.length ? median(s3s) : 0;
    var pitStops = Math.max(entryLaps.length, exitLaps.length);
    var stopLosses = [];
    for (var pi = 0; pi < pitStops; pi++) {
      var inS3 = entryLaps[pi] ? lapTimeToMs(entryLaps[pi].Sector3) : 0;
      var outS1 = exitLaps[pi] ? lapTimeToMs(exitLaps[pi].Sector1) : 0;
      var loss = 0;
      if (inS3 > 0 && avgS3 > 0) loss += Math.max(0, inS3 - avgS3);
      if (outS1 > 0 && avgS1 > 0) loss += Math.max(0, outS1 - avgS1);
      loss = loss * 0.7; // remove ~30% of the raw measure
      stopLosses.push(loss);
    }
    var pitTotalMs = stopLosses.reduce(function(a, b) { return a + b; }, 0);
    var pitBestExtra = stopLosses.length ? Math.min.apply(null, stopLosses) : 0;
    var paceMedianMs = validLapsMs.length ? median(validLapsMs) : 0;
    var teamId = teamIdFor(teamName || car || 'Privateer');
    return {
      DriverID: name,
      TeamID: teamId,
      teamName: teamName,
      carName: car,
      className: isMultiClass ? (row.ClassName || '') : '',
      CarNumber: row.CarNumber,
      FinishingPos: pos,
      StartingPos: grid,
      GridPosition: grid,
      dnf: dnf,
      dsq: dsq,
      Laps: laps,
      Time: totalMs / 1000,
      RaceTime: totalMs / 1000,
      FastestLap: bestLapMs / 1000,
      Points: racePts(pos),
      points: racePts(pos),
      driverId: name,
      teamId: teamId,
      finishingPos: pos,
      startingPos: grid,
      fastestLap: bestLapMs / 1000,
      paceMedianMs: paceMedianMs,
      avgLap: laps > 0 && totalMs > 0 ? (totalMs / laps) / 1000 : 0,
      finishTime: totalMs / 1000,
      gapToNext: null,
      pitStops: pitStops,
      pitTotal: pitTotalMs / 1000,
      pitBest: pitBestExtra / 1000,
      overtakes: null,
      positionsGained: grid > 0 && pos > 0 && pos < 99 ? grid - pos : null,
      recentPerformance: null,
      DNF: dnf ? 1 : 0,
      PolePositionPoints: 0
    };
  }

  /** Median of an array of numbers. */
  function median(arr) {
    if (!arr || !arr.length) return 0;
    var a = arr.slice().sort(function(x, y) { return x - y; });
    var mid = Math.floor(a.length / 2);
    return a.length % 2 ? a[mid] : (a[mid - 1] + a[mid]) / 2;
  }

  function lapTimeToMs(str) {
    if (!str) return 0;
    var parts = String(str).split(':');
    var sec = 0;
    if (parts.length === 3) sec = Number(parts[0]) * 3600 + Number(parts[1]) * 60 + Number(parts[2]);
    else if (parts.length === 2) sec = Number(parts[0]) * 60 + Number(parts[1]);
    else sec = Number(parts[0]);
    return Number.isFinite(sec) ? Math.round(sec * 1000) : 0;
  }

  /* ── Race result rows (sorted by finishing position, enriched like TFG) ─── */
  function enrichRaceRows(data, isSprint) {
    var rows = (data || []).map(function(entry) {
      // AMS / RLT rows are already converted to TFG-style (have driverId + teamName +
      // lowercase fields). Raw F1 drivers have `.Driver`/`.Position`. Detect and
      // only convert raw F1 entries; pass already-converted rows through.
      if (entry && (entry.driverId !== undefined || entry.DriverID !== undefined) && !entry.Driver) {
        return normalizeRow(entry);
      }
      return rowFromBtgDriver(entry, isSprint);
    }).filter(Boolean);
    rows.sort(function(a, b) { return Number(a.finishingPos || 99) - Number(b.finishingPos || 99); });
    for (var i = 0; i < rows.length; i++) {
      rows[i].gapLaps = 0;
      if (rows[i].dnf || rows[i].dsq) { rows[i].gapToNext = null; continue; }
      var ahead = i > 0 ? rows[i - 1] : null;
      if (ahead && !ahead.dnf && !ahead.dsq && Number(ahead.Laps) > Number(rows[i].Laps) && Number(rows[i].Laps) > 0) {
        rows[i].gapLaps = Number(ahead.Laps) - Number(rows[i].Laps);
        rows[i].gapToNext = null;
        continue;
      }
      if (!Number.isFinite(rows[i].finishTime) || rows[i].finishTime <= 0) { rows[i].gapToNext = null; continue; }
      if (i === 0) { rows[i].gapToNext = 0; continue; }
      rows[i].gapToNext = (!ahead.dnf && !ahead.dsq && Number.isFinite(ahead.finishTime) && ahead.finishTime > 0)
        ? Math.max(0, rows[i].finishTime - ahead.finishTime) : null;
    }
    return rows;
  }

  /** Normalize an already-converted TFG-style row to the canonical shape the renderers use. */
  function normalizeRow(r) {
    if (!r) return null;
    var pos = Number(r.finishingPos != null ? r.finishingPos : r.FinishingPos || 0);
    var grid = Number(r.startingPos != null ? r.startingPos : r.StartingPos || 0);
    var dsq = !!r.dsq || rowIsDsq(r);
    var dnf = !dsq && (!!r.dnf || !!r.DNF || pos >= 99);
    var fl = Number(r.fastestLap != null ? r.fastestLap : r.FastestLap || 0);
    var time = Number(r.finishTime != null ? r.finishTime : r.Time != null ? r.Time : 0);
    var laps = Number(r.Laps != null ? r.Laps : r.laps || 0);
    return {
      DriverID: r.driverId != null ? r.driverId : r.DriverID,
      TeamID: r.teamId != null ? r.teamId : r.TeamID,
      teamName: r.teamName,
      carName: r.carName || r.CarName || null,
      className: r.className || r.ClassName || '',
      carNumber: r.carNumber != null ? r.carNumber : r.CarNumber,
      FinishingPos: pos,
      StartingPos: grid,
      GridPosition: grid,
      dnf: dnf,
      dsq: dsq,
      Laps: laps,
      Time: time,
      RaceTime: time,
      FastestLap: fl,
      Points: r.points != null ? r.points : (r.Points != null ? r.Points : racePts(pos)),
      points: r.points != null ? r.points : (r.Points != null ? r.Points : racePts(pos)),
      driverId: r.driverId != null ? r.driverId : r.DriverID,
      teamId: r.teamId != null ? r.teamId : r.TeamID,
      finishingPos: pos,
      startingPos: grid,
      fastestLap: fl,
      paceMedianMs: r.paceMedianMs || 0,
      avgLap: r.avgLap || 0,
      finishTime: time,
      gapToNext: null,
      pitStops: Number(r.pitStops || 0),
      pitTotal: Number(r.pitTotal || 0),
      pitBest: Number(r.pitBest || 0),
      overtakes: r.overtakes != null ? r.overtakes : null,
      positionsGained: r.positionsGained != null ? r.positionsGained : (grid > 0 && pos > 0 && pos < 99 ? grid - pos : null),
      recentPerformance: r.recentPerformance || null,
      DNF: dnf ? 1 : 0,
      PolePositionPoints: 0
    };
  }

  function poleTimeFrom(q3) {
    var times = (q3 || []).map(function(r) { return Number(r.FastestLap); }).filter(function(t) { return Number.isFinite(t) && t > 0; });
    return times.length ? Math.min.apply(null, times) : null;
  }

  /* ── Render ─────────────────────────────────────────────────────────────── */
  function render() {
    if (!appEl) return;
    var focused = appEl.contains(document.activeElement) ? document.activeElement.getAttribute('data-focus-key') : null;
    var html = '';

    // PageHeader (TFG PageHeader)
    html += '<section class="rounded-md border border-white/[0.07] bg-[#161618] p-5">';
    html += '  <div class="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">';
    html += '    <div>';
    html += '      <div class="text-[11px] font-bold uppercase tracking-[0.14em] text-accent-light">Race Weekend</div>';
    html += '      <h2 class="mt-1 text-xl font-bold text-white">' + esc(state.selectedRace ? state.selectedRace.name : 'Select a Race') + '</h2>';
    html += '    </div>';
    html += '    <div class="flex items-center gap-3">';
    html += '      <label class="flex items-center gap-3">';
    html += '        <span class="text-sm font-medium text-secondary-text">Season</span>';
    html += '        <select data-focus-key="season" onchange="BTG.RW.setSeason(this.value)" class="border border-white/10 bg-black/10 px-3 py-2 text-sm text-white outline-none transition focus:border-sky-300/50">';
    state.seasons.forEach(function(y) {
      html += '          <option value="' + y + '" class="bg-[#182026] text-white"' + (y === state.activeSeason ? ' selected' : '') + '>' + y + '</option>';
    });
    html += '        </select>';
    html += '      </label>';
    html += '    </div>';
    html += '  </div>';
    // belowSlot = RaceStrip
    html += '  <div class="mt-4 pt-4 border-t border-white/[0.06]">';
    html += renderRaceStrip();
    html += '  </div>';
    html += '</section>';

    // Formula switcher
    html += '<div class="flex items-center justify-between px-1 mt-4">';
    html += '  <div style="font-size:22px;font-weight:800;color:#f4f4f5;line-height:1.2;border-left:4px solid ' + seriesColor() + ';padding-left:12px;">' + esc(state.activeSeries) + ' Race Weekend</div>';
    html += '  <div style="display:flex;gap:8px;flex-shrink:0;">';
    state.seriesList.forEach(function(f) {
      if (f.id === state.activeSeries) return;
      html += '<button type="button" data-rw-action="series" data-rw-value="' + escAttr(f.id) + '" data-focus-key="series:' + escAttr(f.id) + '" aria-label="Show ' + escAttr(f.name || f.id) + ' series" class="rw-switcher-btn">';
      html += BTG.seriesLogoImg(f.id).replace('class="dp-series-logo"', 'class="rw-series-logo"');
      html += '</button>';
    });
    html += '  </div>';
    html += '</div>';

    // Tabs
    html += '<div class="rw-tabs mt-2">';
    html += renderTabs();
    html += '</div>';

    // Content
    html += '<div class="content-panel mt-4">';
    if (state.loading) {
      html += '<div class="text-center text-sm text-muted-text py-10">Loading race data…</div>';
    } else if (!state.selectedRace) {
      html += '<div class="text-center text-sm text-muted-text py-10">Select a race from the strip above.</div>';
    } else {
      html += renderActiveTab();
    }
    html += '</div>';

    appEl.innerHTML = html;
    if (focused) {
      var target = Array.prototype.find.call(appEl.querySelectorAll('[data-focus-key]'), function(el) { return el.getAttribute('data-focus-key') === focused; });
      (target || appEl.querySelector('[data-focus-key=season]'))?.focus({preventScroll:true});
    }

    // Re-bind hover row effects (event delegation via data-row)
    appEl.querySelectorAll('[data-row]').forEach(function(el) {
      el.addEventListener('mouseover', function(e) {
        var cell = e.target.closest('[data-row]');
        if (!cell) return;
        var grid = cell.closest('.rw-result-grid');
        if (!grid) return;
        var idx = cell.getAttribute('data-row');
        grid.querySelectorAll('.rw-result-grid > div').forEach(function(c) {
          c.classList.remove('!bg-white/[0.05]');
        });
        grid.querySelectorAll('[data-row="' + idx + '"]').forEach(function(c) {
          c.classList.add('!bg-white/[0.05]');
        });
      });
    });
    appEl.querySelectorAll('.rw-result-grid').forEach(function(grid) {
      grid.addEventListener('mouseleave', function() {
        grid.querySelectorAll('.rw-result-grid > div').forEach(function(c) { c.classList.remove('!bg-white/[0.05]'); });
      });
    });
  }

  function renderRaceStrip() {
    var html = '<div class="rw-strip">';
    state.races.forEach(function(r) {
      var isSelected = r.id === state.selectedRaceId;
      var isCompleted = true; // all BTG races considered completed
      var cls = isSelected
        ? 'rw-strip__btn rw-strip__btn--active'
        : isCompleted ? 'rw-strip__btn' : 'rw-strip__btn rw-strip__btn--future';
      html += '<button type="button" class="' + cls + '" data-rw-action="race" data-rw-value="' + escAttr(r.id) + '" data-focus-key="race:' + escAttr(r.id) + '" aria-label="' + escAttr(r.name) + '" aria-pressed="' + isSelected + '" title="' + escAttr(r.name) + '">';
      if (r.flag) {
        html += '<img src="Flags/' + r.flag + '.svg" alt="" class="h-3.5 border border-white/10 rounded-sm" style="height:14px;width:auto;" onerror="this.style.display=\'none\';">';
      }
      html += '<span class="whitespace-nowrap">' + esc(r.tag) + '</span>';
      html += '</button>';
    });
    html += '</div>';
    return html;
  }

  function renderTabs() {
    if (state.selectedRace && state.selectedRace.preSeasonTesting) {
      state.activeTab = 'testing';
      return '<button type="button" class="rw-tab rw-tab--active" aria-pressed="true">🧪 Pre-Season Testing</button>';
    }
    var tabs = [];
    var hasPractice = state.practiceP1.length || state.practiceP2.length || state.practiceP3.length;
    var hasSprintQuali = state.sprintQualiQ1.length || state.sprintQualiQ2.length || state.sprintQualiQ3.length;
    var hasSprint = state.sprintResult.length || state.recordingSessions.sprint;
    var hasQuali = state.qualiQ1.length || state.qualiQ2.length || state.qualiQ3.length;

    if (hasPractice) tabs.push({ id: 'practice', label: '🔧 Practice' });
    tabs.push({ id: 'quali', label: '⏱️ Qualifying' });
    tabs.push({ id: 'grid', label: '📋 Starting Grid' });
    if (hasSprintQuali) tabs.push({ id: 'sprint-quali', label: '⚡ Sprint Quali' });
    if (hasSprint) tabs.push({ id: 'sprint', label: '⚡ Sprint Race' });
    if (hasSprint && (hasQuali || hasSprintQuali)) tabs.push({ id: 'sprint-grid', label: '⚡ Sprint Grid' });
    tabs.push({ id: 'race', label: '🏁 Race Result' });

    // Ensure activeTab is valid
    if (!tabs.some(function(t) { return t.id === state.activeTab; })) state.activeTab = 'race';

    return tabs.map(function(t) {
      return '<button type="button" class="rw-tab' + (t.id === state.activeTab ? ' rw-tab--active' : '') + '" data-rw-action="tab" data-rw-value="' + escAttr(t.id) + '" data-focus-key="tab:' + escAttr(t.id) + '" aria-pressed="' + (t.id === state.activeTab) + '">' + t.label + '</button>';
    }).join('');
  }

  function renderActiveTab() {
    if (state.selectedRace && state.selectedRace.preSeasonTesting) return renderTestingClassification();
    switch (state.activeTab) {
      case 'practice': return renderPracticeGrid();
      case 'quali': return state.recordingSessions.qualifying
        ? renderRecordedQualifying(state.recordingSessions.qualifying)
        : renderQualiGrid(state.qualiQ1, state.qualiQ2, state.qualiQ3, poleTimeFrom(state.qualiQ3));
      case 'grid': return renderStartingGrid(state.raceResult);
      case 'sprint-quali': return renderQualiGrid(state.sprintQualiQ1, state.sprintQualiQ2, state.sprintQualiQ3, null);
      case 'sprint': return state.recordingSessions.sprint ? renderRecordedSession(state.recordingSessions.sprint, 'Sprint') : renderRaceWeekendDetail(state.sprintResult, true);
      case 'sprint-grid': return renderStartingGrid(state.raceResult, '⚡ Sprint Grid');
      case 'race':
      default: return state.recordingSessions.race ? renderRecordedRace(state.recordingSessions.race) : renderRaceWeekendDetail(state.raceResult, false);
    }
  }

  function recordedRaceRows(session) {
    return (session.results || []).map(function (r, i) {
      var team = state.recordingTeams[r.driver] || '';
      return {
        driverId: r.driver, teamName: team, teamId: teamIdFor(team || 'Privateer'), carName: r.car,
        finishingPos: Number(r.position || i + 1), startingPos: r.startingPos || 0,
        positionsGained: r.positionsGained, fastestLap: r.bestLapSeconds || 0,
        Laps: r.laps || 0, dnf: !!r.retired, points: r.points != null ? r.points : racePts(Number(r.position || i + 1)),
        avgLap: r.avgLap || 0, finishTime: r.finishTime || 0,
        pitStops: r.pitStops || 0, pitTotal: r.pitTotal || 0, pitBest: r.pitBest || 0
      };
    });
  }

  function recordedQualifyingRows(session) {
    return (session.results || []).map(function (r, i) {
      var team = state.recordingTeams[r.driver] || '';
      var laps = (r.lapDetails || []).filter(function(l) { return !Number(l.invalidated) && Number(l.lap_seconds) > 0; })
        .map(function(l) { return Number(l.lap_seconds); }).sort(function(a, b) { return a - b; });
      var best = Number(r.bestLapSeconds) || 0;
      var bestIndex = laps.findIndex(function(t) { return Math.abs(t - best) < 0.001; });
      if (bestIndex >= 0) laps.splice(bestIndex, 1);
      if (best > 0) laps.unshift(best);
      return { DriverID: r.driver, teamName: team, TeamID: teamIdFor(team || 'Privateer'),
        qualifyingLaps: laps,
        carName: r.car, FinishingPos: r.position || i + 1, FastestLap: r.bestLapSeconds || 0 };
    });
  }

  function renderRecordedQualifying(session) {
    var rows = recordedQualifyingRows(session);
    var html = renderQualiGrid(rows, [], [], minTime(rows), true);
    return html;
  }

  function renderRecordedRace(session) {
    var rows = recordedRaceRows(session);
    var html = renderRaceWeekendDetail(rows, false);
    return html;
  }

  function renderRecordedSession(session, label) {
    var rows = session.results || [];
    var html = '<h3 class="mb-2 font-bold text-white">' + esc(label) + '</h3>';
    if (session.note) html += '<p class="mb-3 text-xs text-muted-text">' + esc(session.note) + '</p>';
    html += '<div class="overflow-x-auto rounded border border-white/10"><table class="w-full text-left text-sm"><thead><tr class="text-muted-text">';
    ['Pos', 'Driver', 'Car', 'Best lap', 'Laps'].forEach(function (h) { html += '<th class="px-3 py-2">' + h + '</th>'; });
    html += '</tr></thead><tbody>';
    rows.forEach(function (r, i) {
      var driver = esc(r.driver);
      if (Array.isArray(r.lapDetails) && r.lapDetails.length) {
        driver = '<details><summary class="cursor-pointer">' + driver + '</summary><div class="mt-2 text-xs font-normal text-secondary-text">';
        r.lapDetails.forEach(function (lap) {
          driver += '<div>Lap ' + esc(String(lap.lap)) + ' · ' + formatRaceTime(lap.lap_seconds) + (lap.invalidated ? ' · Invalid' : '') + '</div>';
        });
        driver += '</div></details>';
      }
      html += '<tr class="border-t border-white/10"><td class="px-3 py-2">' + esc(String(r.position || i + 1)) + '</td><td class="px-3 py-2 font-bold text-white">' + driver + (r.retired ? ' · RET' : '') + '</td><td class="px-3 py-2">' + esc(r.car || '—') + '</td><td class="px-3 py-2 font-mono">' + formatRaceTime(r.bestLapSeconds) + '</td><td class="px-3 py-2">' + esc(String(r.laps || '—')) + '</td></tr>';
    });
    return html + '</tbody></table></div>';
  }

  function renderTestingClassification() {
    var data = state.testingData;
    if (!data || !Array.isArray(data.results)) {
      return '<div class="text-center text-sm text-muted-text py-8">Pre-season testing classification is not available.</div>';
    }
    var rows = data.results;
    var report = data.report || {};
    var summary = report.summary || {};
    var html = '<section class="rounded-md border border-white/[0.07] bg-[#161618] p-4 mb-4">';
    html += '<div class="text-[10px] font-bold uppercase tracking-[0.14em] text-accent-light">XGT · ' + esc(data.session || 'Pre-Season Testing') + '</div>';
    html += '<h3 class="mt-1 text-xl font-black text-white">Kyalami — Pre-Season Testing Report</h3>';
    html += '<p class="mt-2 text-sm text-secondary-text">' + esc(data.date || '3 February 2024') + ' · Extended practice session · No championship points.</p>';
    html += '</section>';

    html += '<section class="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">';
    html += testingHighlight('Fastest driver', summary.fastestDriver, summary.fastestLap + ' · ' + summary.fastestManufacturer);
    html += testingHighlight('Best average pace', summary.bestAverageDriver, summary.bestAverageLap + ' · ' + summary.bestAverageManufacturer);
    html += testingHighlight('Highest top speed', summary.highestTopSpeed + ' km/h', summary.topSpeedDriver + ' · ' + summary.topSpeedManufacturer);
    html += testingHighlight('Most consistent', summary.mostConsistentDriver, summary.mostConsistentDeviation + ' standard deviation');
    html += '</section>';
    html += '<section class="mb-5 grid grid-cols-2 gap-2 sm:grid-cols-4">';
    html += testingKpi(summary.drivers, 'Drivers');
    html += testingKpi(summary.manufacturers, 'Manufacturers');
    html += testingKpi(summary.timedLaps, 'Available timed laps');
    html += testingKpi(summary.fieldSpread, 'Field spread');
    html += '</section>';

    html += testingSectionHeading('Overall testing classification', 'Ranked by fastest lap. Core classification and pace metrics.');
    var paceOrder=report.averagePaceOrder||[];
    var avgLeader=rows.find(function(r){return r.driver===paceOrder[0];});
    var awardsByDriver={};
    (report.awards||[]).forEach(function(a){
      if(rows.some(function(r){return r.driver===a.driver;})){
        (awardsByDriver[a.driver]=awardsByDriver[a.driver]||[]).push(a.category);
      }
    });
    var sectorByDriver={};
    (report.sectorClassification && report.sectorClassification.rows || []).forEach(function(s){sectorByDriver[s.driver]=s;});
    var headers=['Pos','Driver','Team','Make','Best Lap','Gap','Gap Ahead','Laps','Avg #','Avg Lap','Avg Gap','Top km/h'];
    html += '<section class="mb-5 overflow-x-auto rounded border border-white/[0.07] bg-white/[0.03]">';
    html += '<div class="rw-result-grid grid min-w-[1450px]" style="grid-template-columns:42px minmax(150px,1.2fr) minmax(170px,1.3fr) minmax(105px,.8fr) repeat(3,minmax(80px,.7fr)) 54px 58px repeat(2,minmax(84px,.75fr)) 90px;font-size:10px;">';
    headers.forEach(function(h){html+=testingTableHeader(h);});
    rows.forEach(function(r,i){
      var bg=i%2?'bg-black/25':'bg-white/[0.018]';
      var make=String(r.vehicle||'').split(/\s+/)[0];
      var avgRank=paceOrder.indexOf(r.driver);
      var avgGap=avgRank<=0?'—':secondsFromLap(r.averageLap)-secondsFromLap(avgLeader&&avgLeader.averageLap);
      avgGap=avgRank<=0?'—':'+'+avgGap.toFixed(3);
      var vals=[String(i+1),r.driver,r.team||'—',make||'—',r.bestLap,r.gap||'—',r.gapAhead||'—',String(r.timedLaps==null?'—':r.timedLaps),avgRank<0?'—':String(avgRank+1),r.averageLap||'—',avgGap,r.topSpeed==null?'—':r.topSpeed.toFixed(1)];
      vals.forEach(function(v,j){
        var cls='min-w-0 overflow-hidden truncate px-2 py-2 border-b border-white/[0.04] '+bg;
        if(j===0||j===7||j===8)cls+=' font-mono text-muted-text';
        else if(j===1)cls+=' font-black text-white';
        else cls+=' font-mono text-secondary-text';
        if(j===4&&i===0)cls+=' text-purple-300 font-black';
        if(j===9&&r.driver===summary.bestAverageDriver)cls+=' text-emerald-300 font-black';
        if(j===11&&r.driver===summary.topSpeedDriver)cls+=' text-amber-300 font-black';
        var content=esc(v);
        if(j===2&&r.team)content=testingTeamLogo(r.team)+content;
        if(j===3&&make)content=testingManufacturerLogo(make,r.team)+content;
        html+='<div class="'+cls+'" title="'+escAttr(v)+'">'+content+'</div>';
      });
    });
    html += '</div></section>';

    html += testingSectionHeading('Consistency & sector detail', 'Median and five-lap pace, consistency, best and average sector times, and driver awards.');
    var detailHeaders=['Pos','Driver','Median','Best 5 Avg','Std. Dev.','Best S1','Avg S1','Best S2','Avg S2','Best S3','Avg S3','Awards'];
    html += '<section class="mb-5 overflow-x-auto rounded border border-white/[0.07] bg-white/[0.03]"><div class="rw-result-grid grid min-w-[1700px]" style="grid-template-columns:42px minmax(160px,1.2fr) repeat(3,minmax(100px,.8fr)) repeat(6,minmax(90px,.7fr)) minmax(190px,1.4fr);font-size:10px;">';
    detailHeaders.forEach(function(h){html+=testingTableHeader(h);});
    rows.forEach(function(r,i){
      var bg=i%2?'bg-black/25':'bg-white/[0.018]';
      var sr=sectorByDriver[r.driver]||{};
      var awardText=(awardsByDriver[r.driver]||[]).join(' · ')||'—';
      var vals=[String(i+1),r.driver,r.medianLap||'—',r.bestFiveAverage||'—',r.standardDeviation||'—',sr.bestS1||r.s1||'—',sr.averageS1||'—',sr.bestS2||r.s2||'—',sr.averageS2||'—',sr.bestS3||r.s3||'—',sr.averageS3||'—',awardText];
      vals.forEach(function(v,j){
        var cls='min-w-0 overflow-hidden truncate px-2 py-2 border-b border-white/[0.04] '+bg;
        if(j===0)cls+=' font-mono text-muted-text';
        else if(j===1)cls+=' font-black text-white';
        else if(j===11)cls+=' text-amber-200';
        else cls+=' font-mono text-secondary-text';
        if(j===4&&r.driver===summary.mostConsistentDriver)cls+=' text-emerald-300 font-black';
        html+='<div class="'+cls+'" title="'+escAttr(v)+'">'+esc(v)+'</div>';
      });
    });
    html+='</div></section>';

    html += testingSectionHeading('Manufacturer classification', 'Best lap, aggregate pace, timed laps and top speed by manufacturer.');
    var makes=report.manufacturerClassification||[];
    html += '<section class="mb-5 overflow-x-auto rounded border border-white/[0.07] bg-white/[0.03]"><div class="grid min-w-[950px]" style="grid-template-columns:42px minmax(145px,1.2fr) 80px repeat(5,minmax(100px,.9fr));font-size:11px;">';
    ['Pos','Manufacturer','Drivers','Best Lap','Gap','Timed Laps','Avg Lap','Top Speed'].forEach(function(h){html += testingTableHeader(h);});
    makes.forEach(function(m,i){
      var bg=i%2?'bg-black/25':'bg-white/[0.018]';
      var vals=[String(i+1),m.manufacturer,String(m.drivers),m.bestLap,m.gap,m.timedLaps,m.averageLap,m.topSpeed.toFixed(1)+' km/h'];
      vals.forEach(function(v,j){
        var content=esc(v);
        if(j===1)content=testingManufacturerLogo(m.manufacturer,'')+content;
        html+='<div class="min-w-0 overflow-hidden truncate px-2 py-2 border-b border-white/[0.04] '+bg+(j===1?' font-black text-white':' text-secondary-text')+'" title="'+escAttr(v)+'">'+content+'</div>';
      });
    });
    html += '</div></section>';

    html += '<p class="mt-3 text-xs text-muted-text">Best 5 is each driver’s five fastest eligible laps. Avg # is position by average lap; Avg Gap is the deficit to the average-pace leader. Theoretical best: ' + esc(data.theoreticalBest || '—') + ' (combined sector records). All 341 available timed laps are included in the aggregate metrics.</p>';
    return html;
  }

  function testingHighlight(label, value, detail) {
    return '<div class="rounded-md border border-white/[0.07] bg-[#161618] p-3"><div class="text-[9px] font-bold uppercase tracking-wider text-muted-text">'+esc(label)+'</div><div class="mt-1 text-base font-black text-white">'+esc(value||'—')+'</div><div class="mt-1 text-xs text-secondary-text">'+esc(detail||'')+'</div></div>';
  }

  function testingKpi(value,label) {
    return '<div class="rounded border border-white/[0.07] bg-white/[0.03] p-3"><div class="text-xl font-black text-white">'+esc(value==null?'—':value)+'</div><div class="text-[10px] uppercase tracking-wider text-muted-text">'+esc(label)+'</div></div>';
  }

  function testingSectionHeading(title,subtitle) {
    return '<div class="mb-2 mt-5"><h4 class="text-sm font-black text-white">'+esc(title)+'</h4>'+(subtitle?'<p class="mt-1 text-xs text-muted-text">'+esc(subtitle)+'</p>':'')+'</div>';
  }

  function testingTableHeader(label) {
    return '<div class="px-2 py-2 border-b border-white/10 bg-base-header font-black uppercase tracking-[0.04em] text-muted-text">'+esc(label)+'</div>';
  }

  function secondsFromLap(time) {
    var match=String(time||'').match(/^(\d+):(\d+\.\d+)$/);
    return match?Number(match[1])*60+Number(match[2]):0;
  }

  function testingTeamLogo(teamName) {
    var logo = BTG.teamLogoImg(teamName, 'XGT', 32);
    logo = logo.replace(/style="[^"]*"/, 'style="width:100%;height:100%;object-fit:contain;padding:2px;"');
    return '<span class="rw-test-logo-square mr-1" style="background-color:' + escAttr(testingLogoBackground(teamName)) + ';">' + logo + '</span>';
  }

  function testingManufacturerLogo(vehicle, teamName) {
    var teamForMake = {
      Porsche: 'Baxi DC Racing',
      Toyota: 'Inter Europol Competition',
      BMW: 'Schubert Motorsport'
    };
    return String(vehicle || '').split(/\s*\+\s*/).filter(Boolean).map(function (make) {
      var logo = BTG.carLogoImg(make, 'XGT', 32);
      if (String(make).toLowerCase() === 'cadillac') logo = logo.replace('<img ', '<img class="rw-cadillac-logo" ');
      logo = logo.replace(/style="[^"]*"/, 'style="width:100%;height:100%;object-fit:contain;padding:2px;"');
      var background = String(make).toLowerCase() === 'cadillac'
        ? '#016ffd'
        : testingLogoBackground(teamName || teamForMake[make] || '');
      return '<span class="rw-test-logo-square mr-1" style="background-color:' + escAttr(background) + ';">' + logo + '</span>';
    }).join('');
  }

  function testingLogoBackground(teamName) {
    var contrastColors = {
      'ARC Bratislava': '#0e0ecc',
      'TF Sport': '#616161',
      'Baxi DC Racing': '#65d8ec',
      'Inter Europol Competition': '#fcd116',
      'Schubert Motorsport': '#c90000',
      'B-Max': '#dedede',
      'Haas Racing': '#570000',
      'Andretti Global': '#ffffff',
      'Scuderia Cetilar Shell': '#ffd500',
      'High Class Racing': '#ffffff'
    };
    if (contrastColors[teamName]) return contrastColors[teamName];
    return BTG.DBCache && BTG.DBCache.teamColorHex
      ? (BTG.DBCache.teamColorHex(teamName, true) || BTG.DBCache.teamColorHex(teamName) || '#303038')
      : '#303038';
  }

  /* ── Grid builders (ported from TFG) ────────────────────────────────────── */
  function buildQualiGridMeta(width, cols, single) {
    var available = Math.max(Number(width) || 0, 0);
    var compactMode = available < 900 ? "compact" : available < 1200 ? "medium" : "full";
    var scale = Math.max(0.75, Math.min(1.3, available / 1400));
    var widths = [42, 150]; // Pos, Driver
    cols.forEach(function() { widths.push(110); }); // Team and/or Car
    widths = widths.concat(single ? [88, 88] : [88, 88, 88, 88]);
    var base = widths.map(function(n) { return Math.round(n * scale); });
    return { compactMode: compactMode, allowScroll: true, minWidth: base.reduce(function(s, n) { return s + n; }, 0), template: base.map(function(w) { return w + 'px'; }).join(' ') };
  }

  function buildRaceResultGridMeta(width, isSprint, hasPitData, hasOvertakes, cols) {
    var available = Math.max(Number(width) || 0, 0);
    var compactMode = available < 900 ? "lastNoPhoto" : available < 1080 ? "last" : "full";
    var scale = compactMode === "last" ? 1.0 : Math.max(0.75, Math.min(1.3, available / 1400));
    // Build the column widths from the actual header columns so the template always
    // matches the number of cells emitted (no staircasing).
    var widths = [38, 150]; // Pos, Driver
    cols.forEach(function() { widths.push(110); }); // Team and/or Car
    if (isSprint) {
      widths = widths.concat([88, 72, 46, 48, 54, 46, 82]); // Finish, Gap, Start, Finish, Places, Points, Best Lap
    } else {
      widths = widths.concat([88, 72, 46, 48, 54, 46]); // Finish, Gap, Start, Finish, Places, Points
      widths.push(hasPitData ? 50 : 0);   // Stops
      widths.push(hasPitData ? 72 : 0);   // Pit Time
      widths.push(hasPitData ? 64 : 0);   // Fastest Stop
      widths.push(76);                    // Avg Lap
      widths.push(hasOvertakes ? 72 : 0); // Overtakes
      widths.push(82);                    // Best Lap
    }
    var base = widths.map(function(n) { return Math.round(n * scale); });
    return { compactMode: compactMode, allowScroll: true, minWidth: base.reduce(function(s, n) { return s + n; }, 0), template: base.map(function(w) { return w + 'px'; }).join(' ') };
  }

  /* ── Qualifying grid ────────────────────────────────────────────────────── */
  function renderQualiGrid(q1, q2, q3, poleTime, single) {
    if (!q1.length && !q2.length && !q3.length) {
      return '<div class="text-center text-sm text-muted-text py-8">No qualifying data available</div>';
    }
    var grid;
    var rows = [];

    // build driver map keyed by DriverID (name)
    var map = {};
    (q1 || []).forEach(function(r) { var k = r.DriverID; map[k] = map[k] || {}; map[k].q1 = r; });
    (q2 || []).forEach(function(r) { var k = r.DriverID; map[k] = map[k] || {}; map[k].q2 = r; });
    (q3 || []).forEach(function(r) { var k = r.DriverID; map[k] = map[k] || {}; map[k].q3 = r; });

    var q1Fastest = minTime(q1); var q2Fastest = minTime(q2); var q3Fastest = minTime(q3);
    // AMS / single-session quali has no Q1/Q2/Q3 split — derive pole from any populated list.
    if (poleTime == null) poleTime = q3Fastest || q2Fastest || q1Fastest;

    Object.keys(map).forEach(function(k) {
      var d = map[k];
      var q3v = d.q3, q2v = d.q2, q1v = d.q1;
      var pos = q3v ? Number(q3v.FinishingPos) : q2v ? Number(q2v.FinishingPos) : Number(q1v.FinishingPos);
      var bestTime = q3v ? q3v.FastestLap : q2v ? q2v.FastestLap : q1v.FastestLap;
      var src = q3v || q2v || q1v;
      rows.push({
        key: k,
        pos: pos,
        teamName: src.teamName,
        carName: src.carName || (state.carMap && state.carMap[k] && state.carMap[k].car) || null,
        teamId: src.TeamID,
        qualifyingLaps: src.qualifyingLaps || [],
        q1: q1v ? q1v.FastestLap : null, q1Fast: q1v && q1Fastest && Number(q1v.FastestLap).toFixed(3) === q1Fastest.toFixed(3),
        q2: q2v ? q2v.FastestLap : null, q2Fast: q2v && q2Fastest && Number(q2v.FastestLap).toFixed(3) === q2Fastest.toFixed(3),
        q3: q3v ? q3v.FastestLap : null, q3Fast: q3v && q3Fastest && Number(q3v.FastestLap).toFixed(3) === q3Fastest.toFixed(3),
        gap: formatGapToPole(poleTime, bestTime)
      });
    });
    rows.sort(function(a, b) { return a.pos - b.pos; });
    var cols = entryColumns(rows);
    grid = buildQualiGridMeta(viewportWidth, cols, single);
    grid.template += ' 72px 72px';
    grid.minWidth += 144;
    var header = ['Pos', 'Driver'].concat(cols, single ? ['Best Lap'] : ['Q1', 'Q2', 'Q3'], ['2nd Best', '3rd Best', 'Gap to Pole']);

    var html = '<div class="overflow-x-auto max-w-full rounded border border-white/[0.07] bg-white/[0.03]">';
    html += '<div class="w-full max-w-full min-w-0" style="min-width:' + grid.minWidth + 'px;">';
    html += '<div class="rw-result-grid grid w-full max-w-full min-w-0" style="grid-template-columns:' + grid.template + ';font-size:11px;">';
    header.forEach(function(h, i) {
      html += '<div class="min-w-0 overflow-hidden px-1 py-2 leading-tight border-b border-white/10 bg-base-header font-black uppercase tracking-[0.04em] text-muted-text ' + (i === 1 ? 'cell-driver' : i === 2 ? 'cell-team' : 'cell-data') + '" style="font-size:9px;">' + h + '</div>';
    });
    rows.forEach(function(r, idx) {
      var rowBg = idx % 2 === 1 ? 'bg-black/25' : 'bg-white/[0.018]';
      var dnf = r.pos >= 99;
      var isPole = r.gap === 'Pole';
      html += '<div class="min-w-0 overflow-hidden truncate px-1 py-1 cell-pos border-b border-white/[0.04] ' + rowBg + '" data-row="' + idx + '"><span class="inline-flex h-6 w-8 items-center justify-center rounded border font-mono text-[10px] font-black ' + posTone(r.pos, dnf) + '">' + (dnf ? 'DNF' : r.pos) + '</span></div>';
      html += '<div class="min-w-0 overflow-hidden truncate px-1 py-1 cell-driver border-b border-white/[0.04] ' + rowBg + '" data-row="' + idx + '">' + (grid.compactMode !== 'compact' ? photoHtml(r.key, r.teamName, 24) : '') + '<span class="min-w-0 truncate font-black text-white">' + esc(r.key) + '</span></div>';
      html += entryCellsHtml(r, cols, grid.compactMode, 14, rowBg, idx);
      html += '<div class="min-w-0 overflow-hidden truncate px-1 py-1 font-mono cell-data border-b border-white/[0.04] ' + rowBg + (r.q1Fast ? ' text-purple-400 font-black' : ' text-secondary-text') + '" data-row="' + idx + '">' + formatRaceTime(r.q1) + '</div>';
      if (!single) {
      html += '<div class="min-w-0 overflow-hidden truncate px-1 py-1 font-mono cell-data border-b border-white/[0.04] ' + rowBg + (r.q2Fast ? ' text-purple-400 font-black' : ' text-secondary-text') + '" data-row="' + idx + '">' + formatRaceTime(r.q2) + '</div>';
      html += '<div class="min-w-0 overflow-hidden truncate px-1 py-1 font-mono cell-data border-b border-white/[0.04] ' + rowBg + (r.q3Fast ? ' text-purple-400 font-black' : ' text-secondary-text') + '" data-row="' + idx + '">' + formatRaceTime(r.q3) + '</div>';
      }
      [1, 2].forEach(function(n) {
        html += '<div class="min-w-0 overflow-hidden truncate px-1 py-1 font-mono text-secondary-text cell-data border-b border-white/[0.04] ' + rowBg + '">' + formatRaceTime(r.qualifyingLaps[n] || null) + '</div>';
      });
      html += '<div class="min-w-0 overflow-hidden truncate px-1 py-1 font-mono font-black cell-last cell-data border-b border-white/[0.04] ' + rowBg + (isPole ? ' text-yellow-300' : ' text-accent-light') + '" data-row="' + idx + '">' + r.gap + '</div>';
    });
    html += '</div></div></div>';
    return html;
  }

  function minTime(arr) {
    var times = (arr || []).map(function(r) { return Number(r.FastestLap); }).filter(function(t) { return t > 0; });
    return times.length ? Math.min.apply(null, times) : null;
  }

  /** True if any row carries a real team name (as opposed to a car fallback). */
  function rowsHaveTeams(rows) {
    return (rows || []).some(function(r) {
      var t = r.teamName;
      return t && t !== 'Privateer' && (!r.carName || t !== r.carName);
    });
  }

  /** True if any row carries a car name. */
  function rowsHaveCars(rows) {
    return (rows || []).some(function(r) { return !!r.carName; });
  }

  /**
   * Entry columns for the grid. Series can have real teams (RLT: GT3/GT4) where
   * one team runs several different cars — keep team and car as separate columns.
   */
  function entryColumns(rows) {
    var hasTeams = rowsHaveTeams(rows);
    var hasCars = rowsHaveCars(rows);
    if (hasTeams && hasCars) return ['Team', 'Car'];
    if (hasTeams) return ['Team'];
    return ['Car'];
  }

  /** Display label for a row's entry cell: team name, or car name. */
  function entryCellLabel(row, col) {
    if (col === 'Team') return row.teamName && row.teamName !== 'Privateer' ? shortTeam(row.teamName) : '';
    return row.carName ? shortTeam(row.carName) : '';
  }

  /** Logo for a row's entry cell: team logo, or car manufacturer logo. */
  function entryCellLogo(row, col, size) {
    if (col === 'Team' && row.teamName && row.teamName !== 'Privateer' && BTG.teamLogoCandidates(row.teamName, state.activeSeries).length) {
      return teamLogoHtml(row.teamName, size);
    }
    if (col === 'Car' && row.carName) {
      return BTG.carLogoImg(row.carName, state.activeSeries, size).replace(/style="object-fit:contain;max-width:90px;"/, 'class="rw-team-logo" style="height:' + size + 'px;max-width:70px;"');
    }
    return '';
  }

  /** Render the entry cells (Team and/or Car) for a row. */
  function entryCellsHtml(row, cols, compactMode, size, rowBg, idx) {
    return cols.map(function(col) {
      var label = entryCellLabel(row, col);
      var logo = entryCellLogo(row, col, size);
      var color = col === 'Team' ? teamColorRgb(row.teamName) : 'rgb(113 113 130)';
      return '<div class="min-w-0 overflow-hidden truncate px-1 py-1 cell-team border-b border-white/[0.04] ' + rowBg + '" data-row="' + idx + '" style="color:' + color + '">'
        + (label ? '<span class="min-w-0 truncate font-bold">' + esc(label) + '</span>' : '')
        + logo + '</div>';
    }).join('');
  }

  /** Compact combined label (podium / H2H): "Team · Car" when both exist. */
  function rowLabel(row) {
    var teamName = row.teamName;
    var hasTeam = teamName && teamName !== 'Privateer';
    var carName = row.carName;
    if (hasTeam && carName && carName !== teamName) return shortTeam(teamName) + ' · ' + shortTeam(carName);
    if (hasTeam) return shortTeam(teamName);
    if (carName) return shortTeam(carName);
    return 'Privateer';
  }

  /* ── Practice grid ──────────────────────────────────────────────────────── */
  function renderPracticeGrid() {
    var p1 = state.practiceP1, p2 = state.practiceP2, p3 = state.practiceP3;
    if (!p1.length && !p2.length && !p3.length) {
      return '<div class="text-center text-sm text-muted-text py-8">No practice data available</div>';
    }
    var single = !!(p1.length && !p2.length && !p3.length);
    var rows = [];
    var map = {};
    (p1 || []).forEach(function(r) { var k = r.DriverID; map[k] = map[k] || {}; map[k].p1 = r; });
    (p2 || []).forEach(function(r) { var k = r.DriverID; map[k] = map[k] || {}; map[k].p2 = r; });
    (p3 || []).forEach(function(r) { var k = r.DriverID; map[k] = map[k] || {}; map[k].p3 = r; });
    rows = Object.keys(map).map(function(k) {
      var d = map[k];
      var row = d.p1 || d.p2 || d.p3;
      return {
        key: k, teamName: row.teamName || state.recordingTeams[k] || '',
        carName: row.carName || (state.carMap && state.carMap[k] && state.carMap[k].car) || null,
        p1: d.p1 ? d.p1.FastestLap : null, p1Laps: d.p1 ? d.p1.Laps : 0,
        p2: d.p2 ? d.p2.FastestLap : null, p2Laps: d.p2 ? d.p2.Laps : 0,
        p3: d.p3 ? d.p3.FastestLap : null, p3Laps: d.p3 ? d.p3.Laps : 0
      };
    });
    rows.sort(function(a, b) {
      var ab = a.p3 || a.p2 || a.p1 || Infinity;
      var bb = b.p3 || b.p2 || b.p1 || Infinity;
      return ab - bb;
    });
    var cols = entryColumns(rows);
    var grid = buildQualiGridMeta(viewportWidth, cols, single);
    if (single) { grid.template += ' 54px'; grid.minWidth += 54; }
    var header = ['Pos', 'Driver'].concat(cols, single ? ['Best Lap', 'Gap', 'Laps'] : ['FP1', 'FP2', 'FP3', 'Laps']);
    var p1f = minTime(p1), p2f = minTime(p2), p3f = minTime(p3);
    var html = state.practiceNote ? '<p class="mb-3 text-xs text-muted-text">' + esc(state.practiceNote) + '</p>' : '';
    html += '<div class="overflow-x-auto max-w-full rounded border border-white/[0.07] bg-white/[0.03]">';
    html += '<div class="w-full max-w-full min-w-0" style="min-width:' + grid.minWidth + 'px;">';
    html += '<div class="rw-result-grid grid w-full max-w-full min-w-0" style="grid-template-columns:' + grid.template + ';font-size:11px;">';
    header.forEach(function(h, i) {
      html += '<div class="min-w-0 overflow-hidden px-1 py-2 leading-tight border-b border-white/10 bg-base-header font-black uppercase tracking-[0.04em] text-muted-text ' + (i === 1 ? 'cell-driver' : i === 2 ? 'cell-team' : 'cell-data') + '" style="font-size:9px;">' + h + '</div>';
    });
    rows.forEach(function(r, idx) {
      var rowBg = idx % 2 === 1 ? 'bg-black/25' : 'bg-white/[0.018]';
      html += '<div class="min-w-0 overflow-hidden truncate px-1 py-1 cell-pos border-b border-white/[0.04] ' + rowBg + '" data-row="' + idx + '"><span class="inline-flex h-6 w-8 items-center justify-center rounded border font-mono text-[10px] font-black ' + posTone(idx + 1, false) + '">' + (idx + 1) + '</span></div>';
      html += '<div class="min-w-0 overflow-hidden truncate px-1 py-1 cell-driver border-b border-white/[0.04] ' + rowBg + '" data-row="' + idx + '">' + (grid.compactMode !== 'compact' ? photoHtml(r.key, r.teamName, 24) : '') + '<span class="min-w-0 truncate font-black text-white">' + esc(r.key) + '</span></div>';
      html += entryCellsHtml(r, cols, grid.compactMode, 14, rowBg, idx);
      html += '<div class="min-w-0 overflow-hidden truncate px-1 py-1 font-mono cell-data border-b border-white/[0.04] ' + rowBg + (p1f && r.p1 && Number(r.p1).toFixed(3) === p1f.toFixed(3) ? ' text-purple-400 font-black' : ' text-secondary-text') + '" data-row="' + idx + '">' + formatRaceTime(r.p1) + '</div>';
      if (single) {
        html += '<div class="min-w-0 overflow-hidden truncate px-1 py-1 font-mono cell-data border-b border-white/[0.04] ' + rowBg + ' text-secondary-text">' + (idx === 0 ? '—' : formatGap(r.p1 - p1f)) + '</div>';
      } else {
      html += '<div class="min-w-0 overflow-hidden truncate px-1 py-1 font-mono cell-data border-b border-white/[0.04] ' + rowBg + (p2f && r.p2 && Number(r.p2).toFixed(3) === p2f.toFixed(3) ? ' text-purple-400 font-black' : ' text-secondary-text') + '" data-row="' + idx + '">' + formatRaceTime(r.p2) + '</div>';
      html += '<div class="min-w-0 overflow-hidden truncate px-1 py-1 font-mono cell-data border-b border-white/[0.04] ' + rowBg + (p3f && r.p3 && Number(r.p3).toFixed(3) === p3f.toFixed(3) ? ' text-purple-400 font-black' : ' text-secondary-text') + '" data-row="' + idx + '">' + formatRaceTime(r.p3) + '</div>';
      }
      html += '<div class="min-w-0 overflow-hidden truncate px-1 py-1 font-mono cell-last cell-data border-b border-white/[0.04] ' + rowBg + ' text-secondary-text" data-row="' + idx + '">' + ((r.p1Laps || 0) + (r.p2Laps || 0) + (r.p3Laps || 0) || '—') + '</div>';
    });
    html += '</div></div></div>';
    return html;
  }

  /* ── Race / sprint detail (TFG RaceWeekendDetail) ───────────────────────── */
  function renderRaceWeekendDetail(rawData, isSprint) {
    var rows = enrichRaceRows(rawData, isSprint);
    if (!rows.length) {
      return '<div class="text-center text-sm text-muted-text py-8">No ' + (isSprint ? 'sprint' : 'race') + ' result data available</div>';
    }
    // Only show pit / overtake columns when the data actually provides them.
    // We keep the cells in the grid (rendered as "—") and collapse the track to 0px
    // so CSS grid auto-placement never shifts rows out of alignment.
    var hasPitData = rows.some(function(r) { return r.pitStops > 0 || r.pitTotal > 0; });
    var hasOvertakes = rows.some(function(r) { return r.overtakes != null; });
    var cols = entryColumns(rows);
    var grid = buildRaceResultGridMeta(viewportWidth, isSprint, hasPitData, hasOvertakes, cols);
    var compactMode = grid.compactMode;
    var podium = podiumRows(rows);
    var winner = podium.find(function(r) { return r.finishingPos === 1; });
    var winnerTeamId = winner ? winner.teamId : null;
    var fastest = rows.filter(function(r) { return !r.dsq && r.fastestLap > 10; }).sort(function(a, b) { return a.fastestLap - b.fastestLap; })[0];
    var bestPit = rows.filter(function(r) { return !r.dsq && r.pitBest > 0; }).sort(function(a, b) { return a.pitBest - b.pitBest; })[0];
    var fastestTime = fastest ? fastest.fastestLap : 0;

    var html = '<div class="overflow-hidden border border-white/10 bg-base-deep shadow-[0_0_0_1px_rgba(255,255,255,0.02),0_18px_60px_rgba(0,0,0,0.35)]">';

    // Header
    html += '<div class="flex flex-col gap-3 border-b border-white/10 bg-white/[0.025] p-4 lg:flex-row lg:items-center lg:justify-between">';
    html += '  <div class="min-w-0">';
    html += '    <div class="text-[10px] font-bold uppercase tracking-[0.14em] text-accent-light">' + (isSprint ? 'Sprint Classification' : 'Race Classification') + '</div>';
    html += '    <h3 class="mt-1 truncate text-xl font-black text-white">' + esc(state.selectedRace ? state.selectedRace.name : (isSprint ? 'Sprint Result' : 'Race Result')) + '</h3>';
    html += '  </div>';
    html += '  <div class="grid grid-cols-2 gap-2">';
    html += statTile(fastest ? formatRaceTime(fastest.fastestLap) : '—', 'Fastest Lap', fastest ? driverDisplayName({ name: fastest.driverId }, 'full') : undefined, 'text-purple-400');
    if (!isSprint && hasPitData) html += statTile(bestPit ? formatSeconds(bestPit.pitBest) : '—', 'Best Stop', bestPit ? driverDisplayName({ name: bestPit.driverId }, 'full') : undefined, 'text-emerald-400');
    html += '  </div>';
    html += '</div>';

    html += '<div class="space-y-4 p-4">';

    // Driver of the Day + Podium
    html += '<div class="grid items-stretch gap-4 xl:grid-cols-2">';
    html += renderDriverOfDay(rows, isSprint);
    html += renderPodium(podium, winnerTeamId);
    html += '</div>';

    // Result grid
    html += '<section class="' + (grid.allowScroll ? 'overflow-x-auto' : 'overflow-hidden') + ' max-w-full rounded border border-white/[0.07] bg-white/[0.03]">';
    html += '<div class="w-full max-w-full min-w-0" style="min-width:' + (grid.allowScroll ? grid.minWidth : 0) + 'px;">';
    html += '<div class="rw-result-grid grid w-full max-w-full min-w-0" style="grid-template-columns:' + grid.template + ';font-size:10px;">';

    // Always emit the full column set; collapsed (0px) tracks for missing data keep
    // the grid template length == cells-per-row, so rows never staircase.
    // Team and Car are separate columns when the series has both.
    var cols = entryColumns(rows);
    var headers = ['Pos', 'Driver'].concat(cols, ['Finish Time', 'Gap Ahead', 'Start', 'Finish', 'Places', 'Points']);
    if (!isSprint) headers = headers.concat(['Stops', 'Pit Time', 'Fastest Stop', 'Avg Lap', 'Overtakes']);
    headers.push('Best Lap');
    // Which header cells are collapsed to 0px (matching the template zeroing).
    var hiddenMask = [false, false];
    cols.forEach(function() { hiddenMask.push(false); });
    hiddenMask = hiddenMask.concat([false, false, false, false, false, false, false]);
    if (!isSprint) hiddenMask = hiddenMask.concat([!hasPitData, !hasPitData, !hasPitData, false, !hasOvertakes]);
    hiddenMask.push(false);
    headers.forEach(function(h, i) {
      html += '<div class="min-w-0 px-1 py-2 leading-tight border-b border-white/10 bg-base-header font-black uppercase tracking-[0.04em] text-muted-text ' + (i === 1 ? 'cell-driver' : i >= 2 && i < 2 + cols.length ? 'cell-team' : 'cell-data') + (hiddenMask[i] ? ' cell-hidden' : '') + '" style="font-size:8px;">' + h + '</div>';
    });

    rows.forEach(function(r, idx) {
      var rowBg = idx % 2 === 1 ? 'bg-black/25' : 'bg-white/[0.018]';
      var dnf = r.dnf, dsq = r.dsq;
      var cells = [];
      cells.push('<div class="min-w-0 overflow-hidden truncate px-1 py-1 cell-pos border-b border-white/[0.04] ' + rowBg + '" data-row="' + idx + '"><span class="inline-flex h-6 w-7 items-center justify-center rounded border font-mono text-[10px] font-black ' + posTone(r.finishingPos, dnf, dsq) + '">' + (dsq ? 'DSQ' : dnf ? 'DNF' : r.finishingPos) + '</span></div>');
      cells.push('<div class="min-w-0 overflow-hidden truncate px-1 py-1 cell-driver border-b border-white/[0.04] ' + rowBg + '" data-row="' + idx + '">' + (compactMode !== 'lastNoPhoto' ? photoHtml(r.driverId, r.teamName, 22) : '') + '<span class="min-w-0 truncate font-black text-white">' + esc(driverDisplayName({ name: r.driverId }, compactMode)) + '</span></div>');
      cells.push(entryCellsHtml(r, cols, compactMode, 14, rowBg, idx));
      cells.push('<div class="min-w-0 overflow-hidden truncate px-1 py-1 font-mono text-secondary-text cell-data border-b border-white/[0.04] ' + rowBg + '" data-row="' + idx + '">' + (dnf || dsq ? '-' : formatRaceTime(r.finishTime)) + '</div>');
      cells.push('<div class="min-w-0 overflow-hidden truncate px-1 py-1 font-mono text-secondary-text cell-data border-b border-white/[0.04] ' + rowBg + '" data-row="' + idx + '">' + (dnf || dsq ? '-' : r.gapLaps ? '+' + r.gapLaps + (r.gapLaps === 1 ? ' LAP' : ' LAPS') : formatGap(r.gapToNext)) + '</div>');
      cells.push('<div class="min-w-0 overflow-hidden truncate px-1 py-1 font-mono text-secondary-text cell-data border-b border-white/[0.04] ' + rowBg + '" data-row="' + idx + '">' + (r.startingPos || '—') + '</div>');
      cells.push('<div class="min-w-0 overflow-hidden truncate px-1 py-1 font-mono text-secondary-text cell-data border-b border-white/[0.04] ' + rowBg + '" data-row="' + idx + '">' + (dsq ? 'DSQ' : dnf ? 'DNF' : r.finishingPos || '—') + '</div>');
      cells.push('<div class="min-w-0 overflow-hidden truncate px-1 py-1 font-mono font-black cell-data border-b border-white/[0.04] ' + rowBg + (r.positionsGained > 0 ? ' text-emerald-300' : r.positionsGained < 0 ? ' text-red-300' : ' text-muted-text') + '" data-row="' + idx + '">' + (r.positionsGained == null ? '—' : r.positionsGained > 0 ? '+' + r.positionsGained : r.positionsGained) + '</div>');
      cells.push('<div class="min-w-0 overflow-hidden truncate px-1 py-1 font-mono font-black text-yellow-300 cell-data border-b border-white/[0.04] ' + rowBg + '" data-row="' + idx + '">' + r.points + (r.bonusPoints > 0 ? '<span class="text-emerald-300" title="+' + r.bonusPoints + ' bonus (fastest lap / pole)">+' + r.bonusPoints + '</span>' : '') + '</div>');
      if (!isSprint) {
        cells.push('<div class="min-w-0 overflow-hidden truncate px-1 py-1 font-mono text-secondary-text cell-data border-b border-white/[0.04] ' + rowBg + (!hasPitData ? ' cell-hidden' : '') + '" data-row="' + idx + '">' + (hasPitData ? (r.pitStops || '—') : '—') + '</div>');
        cells.push('<div class="min-w-0 overflow-hidden truncate px-1 py-1 font-mono text-secondary-text cell-data border-b border-white/[0.04] ' + rowBg + (!hasPitData ? ' cell-hidden' : '') + '" data-row="' + idx + '">' + (hasPitData ? formatSeconds(r.pitTotal) : '—') + '</div>');
        cells.push('<div class="min-w-0 overflow-hidden truncate px-1 py-1 font-mono ' + (hasPitData && bestPit && r.pitBest > 0 && r.pitBest === bestPit.pitBest ? 'text-emerald-300 font-black' : 'text-secondary-text') + ' cell-data border-b border-white/[0.04] ' + rowBg + (!hasPitData ? ' cell-hidden' : '') + '" data-row="' + idx + '">' + (hasPitData ? (r.pitBest > 0 ? formatSeconds(r.pitBest) : '—') : '—') + '</div>');
        cells.push('<div class="min-w-0 overflow-hidden truncate px-1 py-1 font-mono text-secondary-text cell-data border-b border-white/[0.04] ' + rowBg + '" data-row="' + idx + '">' + formatRaceTime(r.avgLap) + '</div>');
        cells.push('<div class="min-w-0 overflow-hidden truncate px-1 py-1 font-mono text-secondary-text cell-data border-b border-white/[0.04] ' + rowBg + (!hasOvertakes ? ' cell-hidden' : '') + '" data-row="' + idx + '">' + (r.overtakes == null ? '—' : r.overtakes) + '</div>');
      }
      cells.push('<div class="min-w-0 overflow-hidden truncate px-1 py-1 font-mono cell-last cell-data border-b border-white/[0.04] ' + rowBg + (r.fastestLap > 10 && r.fastestLap === fastestTime ? ' text-purple-400 font-black' : ' text-secondary-text') + '" data-row="' + idx + '">' + formatRaceTime(r.fastestLap) + '</div>');
      html += cells.join('');
    });

    html += '</div></div></section>';
    html += '</div></div>'; // space-y-4, outer
    return html;
  }

  function statTile(value, label, subLabel, color) {
    var isHex = color && (color.indexOf('#') === 0 || color.indexOf('rgb') === 0 || color.indexOf('hsl') === 0);
    var cls = isHex ? '' : (color || 'text-white');
    var style = isHex ? ' style="color:' + color + ';"' : '';
    var html = '<div class="text-center bg-white/[0.01] border border-white/[0.04] rounded p-1.5">';
    html += '<div class="text-lg font-extrabold ' + cls + '"' + style + '>' + value + '</div>';
    html += '<div class="text-[8px] font-semibold uppercase tracking-[0.04em] text-muted-text mt-0.5">' + label + '</div>';
    if (subLabel) html += '<div class="text-[9px] font-bold text-white mt-0.5 truncate max-w-[120px]" title="' + esc(subLabel) + '">' + esc(subLabel) + '</div>';
    html += '</div>';
    return html;
  }

  /* ── Driver of the Day (ported scoring) ─────────────────────────────────── */

  /** Resolve the 'point in time' of a race: which season it belongs to, its
      round within that season, and the season year. DoTD must never use results
      from races AFTER this point (no future rounds / seasons leak in). */
  function cacheRacePoint(cache, raceId) {
    if (!cache || raceId == null) return null;
    var race = null;
    (cache.races || []).forEach(function (r) { if (String(r.race_id) === String(raceId)) race = r; });
    if (!race) return null;
    var year = 0, series = '';
    (cache.race_seasons || []).forEach(function (rs) {
      if (String(rs.season_id) === String(race.season_id)) {
        year = Number(rs.year) || 0;
        series = rs.series_id;
      }
    });
    return { seasonId: String(race.season_id), series: series, round: Number(race.round_number) || 0, year: year };
  }

  /** Build a career-prestige score per driver from the DB cache.
      Weighted by series tier + recency (mainly last few seasons); extra
      bonus for podiums, even more for wins, and the most for a title.
      `point` scopes everything to race results at-or-before that race, so
      later rounds/seasons can't leak into the score. */
  function buildPrestigeMap(cache, point) {
    var m = {};
    if (!cache) return m;
    var tierW = {};
    (cache.series || []).forEach(function (s) {
      var t = Number(s.tier) || 2;
      tierW[String(s.series_id)] = t === 1 ? 1 : t === 2 ? 0.8 : 0.6;
    });
    var seasonInfo = {};
    var maxYear = 0;
    (cache.race_seasons || []).forEach(function (rs) {
      var y = Number(rs.year) || 0;
      seasonInfo[String(rs.season_id)] = { series: rs.series_id, year: y };
      if (y > maxYear) maxYear = y;
    });
    var raceSeason = {};
    var raceRound = {};
    (cache.races || []).forEach(function (r) {
      raceSeason[String(r.race_id)] = r.season_id;
      raceRound[String(r.race_id)] = Number(r.round_number) || 0;
    });
    var refYear = point ? point.year : maxYear;
    var rec = function (y) {
      var d = refYear - y;
      if (d <= 0) return 1;      // current season
      if (d === 1) return 0.8;   // previous
      if (d === 2) return 0.5;   // season before that
      return 0.2;                // all others
    };
    var add = function (nm, v) {
      var k = String(nm || '').toLowerCase().replace(/\s+/g, ' ').trim();
      if (!k) return;
      m[k] = (m[k] || 0) + v;
    };
    // Only count a result if its race happened at-or-before the viewed race.
    var atOrBefore = function (raceId) {
      if (!point) return true;
      var sid = String(raceSeason[String(raceId)] || '');
      var si = seasonInfo[sid];
      if (!si) return false;
      if (si.year < point.year) return true;                     // earlier seasons: fully in the past
      if (si.year > point.year) return false;                    // future season
      if (sid === point.seasonId) return raceRound[String(raceId)] <= point.round;  // same season: up to current round
      return true;                                               // same year, other series: parallel
    };
    // Per-race finishing positions, weighted by tier + recency.
    (cache.race_results || []).forEach(function (rr) {
      if (!atOrBefore(rr.race_id)) return;
      var info = seasonInfo[raceSeason[String(rr.race_id)]];
      if (!info) return;
      var w = (tierW[String(info.series)] || 0.6) * rec(info.year);
      var pos = Number(rr.finish_position);
      if (pos <= 0 || pos >= 99) return;
      var base = pos === 1 ? 25 : pos === 2 ? 18 : pos === 3 ? 15 : pos <= 6 ? 10 : pos <= 10 ? 6 : 2;
      add(rr.driver_name, base * w);
      if (pos === 1) add(rr.driver_name, 15 * w);      // extra for a win
      else if (pos <= 3) add(rr.driver_name, 6 * w);   // extra for a podium
    });
    // Season standings: championships + season win/podium counts. Only count
    // COMPLETED seasons (before the current one) — a title can't be claimed
    // mid-season, and the current season's aggregate may include later rounds.
    (cache.season_driver_standings || []).forEach(function (sd) {
      var info = seasonInfo[String(sd.season_id)];
      if (!info) return;
      if (point && info.year >= point.year) return;
      var w = (tierW[String(info.series)] || 0.6) * rec(info.year);
      var p = Number(sd.position);
      if (p === 1) add(sd.driver_name, 100 * w);       // title
      else if (p === 2) add(sd.driver_name, 50 * w);
      else if (p === 3) add(sd.driver_name, 30 * w);
      add(sd.driver_name, (Number(sd.wins) || 0) * 12 * w);
      add(sd.driver_name, (Number(sd.podiums) || 0) * 5 * w);
    });
    // Consecutive world championships (per series): extra bonus per back-to-back
    // title (a 3-peat scores +60 twice, a 2-peat +60 once).
    var champs = {};
    (cache.season_driver_standings || []).forEach(function (sd) {
      var info = seasonInfo[String(sd.season_id)];
      if (!info || Number(sd.position) !== 1) return;
      if (point && info.year >= point.year) return;
      var k = String(sd.driver_name || '').toLowerCase().replace(/\s+/g, ' ').trim() + '|' + String(info.series);
      (champs[k] = champs[k] || []).push(info.year);
    });
    Object.keys(champs).forEach(function (k) {
      var sep = k.indexOf('|');
      var nm = k.slice(0, sep), series = k.slice(sep + 1);
      var years = champs[k].slice().sort(function (a, b) { return a - b; });
      var w = tierW[series] || 0.6;
      for (var i = 1; i < years.length; i++) {
        if (years[i] === years[i - 1] + 1) add(nm, 60 * w);
      }
    });
    return m;
  }
  function prestigeOf(name) {
    if (!state.prestigeMap) {
      var raw = window.BTG && BTG.DBCache && BTG.DBCache.data ? BTG.DBCache.data() : null;
      var pt = state.racePoint || (raw ? cacheRacePoint(raw, state.selectedRaceId) : null);
      state.prestigeMap = buildPrestigeMap(raw, pt);
    }
    var k = String(name || '').toLowerCase().replace(/\s+/g, ' ').trim();
    return state.prestigeMap[k] || 0;
  }

  /** Build a recent-form baseline per driver: average finishing position over
      the current + previous season (recency 1x / 0.8x), weighted by series tier.
      Used to reward sudden jumps in performance (a driver who has been bad all
      season suddenly taking a podium = DoTD material). `point` scopes it to
      race results at-or-before the viewed race (no later rounds/seasons). */
  function buildFormMap(cache, point) {
    var m = {};
    if (!cache) return m;
    var tierW = {};
    (cache.series || []).forEach(function (s) {
      var t = Number(s.tier) || 2;
      tierW[String(s.series_id)] = t === 1 ? 1 : t === 2 ? 0.8 : 0.6;
    });
    var seasonInfo = {};
    var maxYear = 0;
    (cache.race_seasons || []).forEach(function (rs) {
      var y = Number(rs.year) || 0;
      seasonInfo[String(rs.season_id)] = { series: rs.series_id, year: y };
      if (y > maxYear) maxYear = y;
    });
    var raceSeason = {};
    var raceRound = {};
    (cache.races || []).forEach(function (r) {
      raceSeason[String(r.race_id)] = r.season_id;
      raceRound[String(r.race_id)] = Number(r.round_number) || 0;
    });
    var atOrBefore = function (raceId) {
      if (!point) return true;
      var sid = String(raceSeason[String(raceId)] || '');
      var si = seasonInfo[sid];
      if (!si) return false;
      if (si.year < point.year) return true;
      if (si.year > point.year) return false;
      if (sid === point.seasonId) return raceRound[String(raceId)] <= point.round;
      return true;
    };
    var acc = {}; // key → {sum, weight}
    var add = function (nm, pos, w) {
      var k = String(nm || '').toLowerCase().replace(/\s+/g, ' ').trim();
      if (!k || pos <= 0 || pos >= 99) return;
      var a = acc[k] = acc[k] || { sum: 0, weight: 0 };
      a.sum += pos * w;
      a.weight += w;
    };
    (cache.race_results || []).forEach(function (rr) {
      if (!atOrBefore(rr.race_id)) return;
      var info = seasonInfo[raceSeason[String(rr.race_id)]];
      if (!info) return;
      var tw = tierW[String(info.series)] || 0.6;
      var y = info.year;
      var rec = y === maxYear ? 1 : (maxYear - y === 1 ? 0.8 : 0);
      if (rec <= 0) return; // only current + previous season
      add(rr.driver_name, Number(rr.finish_position), rec * tw);
    });
    Object.keys(acc).forEach(function (k) {
      var a = acc[k];
      if (a.weight > 0) m[k] = a.sum / a.weight;
    });
    return m;
  }
  function formOf(name) {
    if (!state.formMap) {
      var raw = window.BTG && BTG.DBCache && BTG.DBCache.data ? BTG.DBCache.data() : null;
      var pt = state.racePoint || (raw ? cacheRacePoint(raw, state.selectedRaceId) : null);
      state.formMap = buildFormMap(raw, pt);
    }
    var k = String(name || '').toLowerCase().replace(/\s+/g, ' ').trim();
    return state.formMap[k] || null;
  }

  /** Map a career-prestige score to the finishing position that driver is
      "expected" to deliver. Higher prestige = harsher standard (8x champion is
      expected to win), so an ordinary strong finish earns little DoTD credit. */
  function expectedPosFor(prest) {
    if (prest >= 400) return 1;
    if (prest >= 220) return 2;
    if (prest >= 150) return 3;
    if (prest >= 100) return 5;
    if (prest >= 60) return 8;
    if (prest >= 30) return 11;
    return 15;
  }

  function renderDriverOfDay(rows, isSprint) {
    // Winning margin = gap from P2 to P1 (both have absolute finish times).
    var sorted = rows.slice().sort(function (a, b) { return (a.finishingPos || 99) - (b.finishingPos || 99); });
    var p1row = sorted[0], p2row = sorted[1];
    var winMargin = 0;
    if (p1row && p2row && Number(p1row.finishingPos) === 1 && Number(p2row.finishingPos) === 2 &&
        p1row.finishTime > 0 && p2row.finishTime > 0) {
      winMargin = p2row.finishTime - p1row.finishTime;
    }
    var candidates = rows.filter(function(r) { return !r.dnf && !r.dsq && r.finishingPos > 0 && r.finishingPos < 99; }).map(function(r) {
      var perf = r.recentPerformance || {};
      var formRaw = Number(perf.avg || 1.1);
      var winsRaw = Number(perf.wins || 0);
      var podsRaw = Number(perf.podiums || 0);
      var gain = Number(r.positionsGained || 0);
      var pos = r.finishingPos;
      var carPct = Number(null);
      var underdog = Number.isFinite(carPct) && carPct > 0 ? (100 - carPct) / 100 : 0.5;
      var prest = prestigeOf(r.driverId);
      var overtakes = Number(r.overtakes || 0);
      var expPos = expectedPosFor(prest);
      var overPerf = expPos - pos;   // >0 = beat expectation, <0 = underperformed
      // High prestige shrinks the credit for a high finish (it was expected);
      // beating expectation restores it, exceeding it boosts it.
      var expFactor = Math.min(1, Math.max(0.15, 0.35 + overPerf * 0.08));
      var expectationScore = overPerf > 0 ? Math.min(90, overPerf * 8) : overPerf * 6;
      var recognitionTerm = Math.min(25, prest * 0.06);
      // Sudden performance: how far above their recent form (current+previous
      // season avg finish) they finished today. A big jump = big DoTD bonus.
      var baseForm = formOf(r.driverId);
      var formJump = baseForm != null ? baseForm - pos : 0;
      var surpriseScore = formJump >= 4 ? Math.min(110, formJump * formJump * 1.4) : 0;

      var historyScore = (formRaw / 2.35) * 12 + (winsRaw * winsRaw * 2.5) + (podsRaw * 0.5);
      var gainScore = gain > 0 ? gain * gain * 6 : 0;
      var finishBonus = (pos === 1 ? 180 : pos === 2 ? 120 : pos === 3 ? 80 : pos <= 6 ? 35 : pos <= 10 ? 10 : 0) * expFactor;
      var overtakeScore = overtakes >= 3 ? Math.min(60, overtakes * overtakes * 0.6) : 0;
      var marginBonus = pos === 1 && winMargin >= 5 ? Math.min(120, 40 + winMargin * 3) : 0;
      var carScore = underdog * underdog * 18;
      var raw = Math.max(1, historyScore + gainScore + finishBonus + overtakeScore + marginBonus + carScore + expectationScore + recognitionTerm + surpriseScore);
      var dotdScore = Math.pow(raw, 1.35);
      return { driverId: r.driverId, teamName: r.teamName, teamId: r.teamId, finishingPos: r.finishingPos, positionsGained: r.positionsGained, dotdScore: dotdScore, gainScore: gainScore, overtakeScore: overtakeScore, marginBonus: marginBonus, prestige: prest, expectationScore: expectationScore, surpriseScore: surpriseScore, formAvg: baseForm, carScore: carScore, carPct: null, wins: winsRaw, podiums: podsRaw, isHome: false };
    }).sort(function(a, b) { return b.dotdScore - a.dotdScore || b.positionsGained - a.positionsGained || a.finishingPos - b.finishingPos; });

    var winner = candidates[0];
    if (!winner) {
      return '<section class="rounded border border-white/[0.07] bg-white/[0.03] p-3"><div class="text-[11px] font-black uppercase tracking-[0.14em] text-muted-text">Driver of the Day</div><div class="text-center text-sm text-muted-text py-4">No eligible driver data.</div></section>';
    }
    var voteTotal = candidates.reduce(function(s, c) { return s + Math.max(0, c.dotdScore); }, 0) || 1;
    var topVotes = candidates.slice(0, 4).map(function(c) { return { c: c, votePct: (Math.max(0, c.dotdScore) / voteTotal) * 100 }; });
    var others = topVotes.slice(1, 4);

    var html = '<div class="border-glow-card" style="--team-rgb:' + teamRegistryTriplet(winner.teamId) + ';--border-radius:0px;--card-bg:#090a0f;--glow-padding:18px;">';
    html += '<span class="edge-light"></span>';
    html += '<div class="border-glow-inner"><section class="h-full rounded border border-white/[0.07] bg-white/[0.03] p-3 shadow-[inset_0_0_24px_rgba(245,158,11,0.04)]">';
    html += '<div class="flex items-center justify-between gap-2"><div class="text-[11px] font-black uppercase tracking-[0.14em]" style="color:' + teamColorRgb(winner.teamName) + '">Driver of the Day</div><div class="text-2xl font-black leading-none" style="color:' + teamColorRgb(winner.teamName) + '">' + topVotes[0].votePct.toFixed(1) + '%</div></div>';
    html += '<div class="mt-3 flex items-center gap-3">' + photoHtml(winner.driverId, winner.teamName, 56) + '<div class="min-w-0 flex-1"><div class="truncate text-[16px] font-black" style="color:#ffffff">' + esc(driverDisplayName({ name: winner.driverId }, 'full')) + '</div><div class="mt-1 flex items-center gap-2 text-xs font-bold" style="color:' + teamColorRgb(winner.teamName) + '">' + rowLogoHtml(winner, 18) + '<span class="truncate">' + esc(rowLabel(winner)) + '</span></div></div></div>';
    html += '<div class="mt-4 space-y-2.5">';
    others.forEach(function(o, idx) {
      var c = o.c;
      html += '<div class="flex items-center gap-2 text-xs">';
      html += '<span class="w-4 text-right font-mono font-black text-muted-text">' + (idx + 2) + '</span>';
      html += '<span class="truncate font-black text-white">' + esc(driverDisplayName({ name: c.driverId }, 'full')) + '</span>';
      html += '<div class="ml-auto flex items-center gap-2"><div class="h-1.5 w-16 overflow-hidden rounded bg-white/[0.06]"><div class="h-full" style="width:' + Math.max(3, o.votePct) + '%;background:' + teamColorRgb(c.teamName) + ';"></div></div><span class="w-10 text-right font-mono font-black text-white">' + o.votePct.toFixed(1) + '%</span></div>';
      html += '</div>';
    });
    html += '</div></section></div></div>';
    return html;
  }

  function podiumRows(rows) {
    return rows.filter(function(r) { return !r.dnf && !r.dsq && r.finishingPos > 0 && r.finishingPos <= 3; })
      .sort(function(a, b) { return a.finishingPos - b.finishingPos; });
  }

  function renderPodium(podium, winnerTeamId) {
    var html = '<div class="border-glow-card" style="--team-rgb:' + (winnerTeamId ? 'var(--accent-rgb)' : 'var(--accent-rgb)') + ';--border-radius:0px;--card-bg:#090a0f;--glow-padding:18px;">';
    html += '<span class="edge-light"></span>';
    html += '<div class="border-glow-inner"><section class="h-full rounded border border-white/[0.07] bg-white/[0.03] p-3">';
    html += '<div class="mb-3 text-[11px] font-black uppercase tracking-[0.14em] text-muted-text">Podium</div>';
    html += '<div class="grid grid-cols-3 gap-2">';
    [2, 1, 3].forEach(function(pos) {
      var p = null;
      podium.forEach(function(r) { if (r.finishingPos === pos) p = r; });
      var medal = podiumMedalStyle(pos);
      html += '<div class="' + (pos === 1 ? 'mt-0' : 'mt-5') + '"><div class="flex min-w-0 flex-col items-center p-2 text-center" style="background:' + medal.bg + ';color:' + medal.text + ';border:1px solid ' + medal.border + ';">';
      html += '<div class="text-[10px] font-black uppercase tracking-[0.12em]">P' + pos + '</div>';
      if (p) html += photoHtml(p.driverId, p.teamName, 56);
      else html += '<div class="h-[56px]"></div>';
      html += '<div class="mt-2 max-w-full truncate text-xs font-black text-white">' + (p ? esc(driverDisplayName({ name: p.driverId }, 'full')) : '—') + '</div>';
      if (p) html += rowLogoHtml(p, 18);
      html += '</div></div>';
    });
    html += '</div></section></div></div>';
    return html;
  }

  /* ── Starting Grid Visual (TFG StartingGridVisual + GridSlot) ───────────── */
  function renderStartingGrid(rawData, title) {
    var rows = (rawData || []).map(function(entry) {
      // Rows may already be converted (RLT/AMS) or raw F1-style entries.
      var isRow = typeof entry.finishingPos !== 'undefined' || typeof entry.carName !== 'undefined';
      var r = isRow ? entry : rowFromBtgDriver(entry, false);
      return {
        DriverID: r.driverId || r.DriverID,
        carNumber: r.carNumber != null ? r.carNumber : r.CarNumber != null ? r.CarNumber : (entry.Driver && entry.Driver.PermanentNumber),
        TeamID: r.teamId || r.TeamID,
        teamName: r.teamName,
        carName: r.carName || (state.carMap && state.carMap[r.driverId || r.DriverID] && state.carMap[r.driverId || r.DriverID].car) || null,
        gridPos: (r.startingPos || r.StartingPos || r.GridPosition || r.FinishingPos || r.finishingPos || 0)
      };
    });
    var grid = rows.filter(function(r) { return r.gridPos > 0; }).sort(function(a, b) { return a.gridPos - b.gridPos; });
    var pitlane = rows.filter(function(r) { return r.gridPos === 0; });
    if (!grid.length && !pitlane.length) {
      return '<div class="text-center text-sm text-muted-text py-8">No grid data available</div>';
    }
    var leftSlots = [], rightSlots = [];
    grid.forEach(function(d, i) { if (i % 2 === 0) leftSlots.push(d); else rightSlots.push(d); });

    var html = '<div><h3 class="text-sm font-bold text-white mb-4 px-2">' + esc(title || '🏁 Starting Grid') + '</h3>';
    html += '<div class="sg-track"><div class="sg-track__surface">';
    html += '<div class="sg-col sg-col--left">' + leftSlots.map(gridSlotHtml).join('') + '</div>';
    html += '<div class="sg-col sg-col--right">' + rightSlots.map(gridSlotHtml).join('') + '</div>';
    html += '</div></div>';
    if (pitlane.length) {
      html += '<div class="mt-4"><div class="px-2 py-1.5 text-[10px] font-black uppercase tracking-[0.12em] text-red-400 border-y border-white/10 bg-red-500/10 mb-2">Pit Lane Start</div>';
      html += '<div class="grid grid-cols-1 gap-2">' + pitlane.map(gridSlotHtml).join('') + '</div></div>';
    }
    html += '</div>';
    return html;
  }

  function gridDriverNumber(d) {
    if (d.carNumber != null && String(d.carNumber).trim() !== '' && Number(d.carNumber) > 0) return d.carNumber;
    var data = BTG.DBCache && BTG.DBCache.data ? BTG.DBCache.data() : null;
    var name = String(d.DriverID || '').trim().toLowerCase();
    var driver = name && ((data && data.drivers) || []).find(function(x) { return String(x.full_name || '').trim().toLowerCase() === name || String(x.driver_name || '').trim().toLowerCase() === name; });
    return driver && Number(driver.driver_number) > 0 ? driver.driver_number : null;
  }

  function gridSlotHtml(d) {
    var teamColor = teamColorRgb(d.teamName);
    var isPitlane = d.gridPos === 0;
    var number = gridDriverNumber(d);
    return '<div class="sg-slot" style="border-left-color:' + teamColor + ';opacity:' + (isPitlane ? 0.7 : 1) + ';">'
      + '<div class="sg-slot__pos">' + (isPitlane ? 'PL' : 'P' + d.gridPos) + '</div>'
      + photoHtml(d.DriverID, d.teamName, 44)
      + '<div class="sg-slot__info"><div class="sg-slot__name" style="color:' + teamColor + '">' + esc(driverDisplayName({ name: d.DriverID }, 'full')) + '</div>'
      + '<div class="sg-slot__team">' + rowLogoHtml(d, 12) + '<span>' + esc(d.teamName && d.teamName !== 'Privateer' ? shortTeam(d.teamName) : (d.carName || 'Privateer')) + '</span></div></div>'
      + '<div class="sg-slot__num" style="color:' + teamColor + '">' + (number != null ? esc(number) : '—') + '</div>'
      + '</div>';
  }

  /* ── Shared cell helpers ────────────────────────────────────────────────── */
  function shortTeam(name) {
    if (!name) return 'Privateer';
    return String(name).replace(/ F[123]$/, '');
  }

  function photoHtml(driverName, teamName, size) {
    var bases = (window.BTG && BTG.driverPhotoCandidates) ? BTG.driverPhotoCandidates(driverName) : [];
    if (!bases.length) {
      return '<span class="rw-photo" style="width:' + size + 'px;height:' + size + 'px;border-radius:50%;display:inline-flex;align-items:center;justify-content:center;background:rgba(0,0,0,0.3);flex-shrink:0;font-size:' + Math.round(size * 0.4) + 'px;color:#71717a;">?</span>';
    }
    // Dot-name photos (e.g. kaj.ten.voorde) + underscore fallback, thumbs first.
    var urls = [];
    bases.forEach(function (b) { urls.push(b.replace('logos/drivers/', 'logos/drivers/thumbs/') + '.webp'); });
    bases.forEach(function (b) { urls.push(b + '.webp'); urls.push(b + '.png'); });
    var chain = escAttr(urls.join('|'));
    return '<span class="rw-photo" style="width:' + size + 'px;height:' + size + 'px;"><img src="' + escAttr(urls[0]) + '" onload="this.style.opacity=1" style="opacity:0;width:100%;height:100%;object-fit:cover;" data-logos="' + chain + '" data-logo-idx="0" onerror="BTG.driverPhotoStep(this)"></span>';
  }

  function teamLogoHtml(teamName, size) {
    return BTG.teamLogoImg(teamName, state.activeSeries, size).replace(/style="object-fit:contain;max-width:90px;"/, 'class="rw-team-logo" style="height:' + size + 'px;max-width:70px;"');
  }

  /** Team cell logo: use the team logo; if the driver has no team, use the car's manufacturer logo. */
  function rowLogoHtml(row, size) {
    var teamName = row.teamName;
    var hasTeam = teamName && teamName !== 'Privateer';
    if (hasTeam && BTG.teamLogoCandidates(teamName, state.activeSeries).length) {
      return teamLogoHtml(teamName, size);
    }
    if (row.carName) return BTG.carLogoImg(row.carName, state.activeSeries, size).replace(/style="object-fit:contain;max-width:90px;"/, 'class="rw-team-logo" style="height:' + size + 'px;max-width:70px;"');
    return '';
  }

  function teamRegistryTriplet(teamId) {
    var t = Object.keys(teamRegistry).map(function(k) { return teamRegistry[k]; }).filter(function(x) { return x.id === teamId; })[0];
    return t ? t.color.replace(/\s*,\s*/g, ' ') : 'var(--accent-rgb)';
  }

  function seriesColor() {
    // Data-driven accent color for the active series (never hardcoded per series).
    return 'rgb(' + BTG.seriesAccent(state.activeSeries) + ')';
  }

  /* ── Escaping ───────────────────────────────────────────────────────────── */
  function esc(s) {
    return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  function escAttr(s) { return esc(s).replace(/'/g, '&#39;'); }

  /* ── Public API (called by race-weekend controls) ────────────────────────────── */
  BTG.RW = {
    setSeries: function(id) {
      if (id === state.activeSeries) return;
      linkedRound = null;
      state.activeSeries = id;
      ptsCache = {};
      scoreSessionCache = {};
      state.seasons = BTG.Data.getSeasons(id);
      state.activeSeason = state.seasons[0] || 2024;
      state.selectedRaceId = null;
      state.selectedRace = null;
      state.activeTab = 'race';
      state.raceResult = []; state.sprintResult = [];
      loadRaces();
    },
    setSeason: function(y) {
      linkedRound = null;
      state.activeSeason = Number(y);
      state.selectedRaceId = null;
      state.selectedRace = null;
      state.activeTab = 'race';
      loadRaces();
    },
    selectRace: function(id) {
      state.selectedRace = state.races.filter(function(r) { return r.id === id; })[0] || null;
      state.selectedRaceId = id;
      state.activeTab = 'race';
      if (state.selectedRace) loadSelectedRaceData();
    },
    setTab: function(t) {
      state.activeTab = t;
      render();
    }
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
