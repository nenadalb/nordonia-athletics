// School-year guard, per-source schedule parsers, and multi-source merging.
// Pure functions (no browser needed) so they can be tested on their own.

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const clean = (s) => String(s ?? '').replace(/\s+/g, ' ').trim();
const pad = (n) => String(n).padStart(2, '0');

/* ---------------------------------------------------------------- school year */

/** School year runs Aug 1 – Jul 31. Aug–Dec belong to the year that starts that August. */
export function schoolYear(now = new Date()) {
  const month = now.getMonth(); // 0 = Jan
  const startYear = month >= 7 ? now.getFullYear() : now.getFullYear() - 1;
  const yy = (n) => String(n % 100).padStart(2, '0');
  return {
    startYear,
    start: `${startYear}-08-01`,
    end: `${startYear + 1}-07-31`,
    short: `${yy(startYear)}-${yy(startYear + 1)}`, // "26-27" (MaxPreps style)
    long: `${startYear}-${yy(startYear + 1)}`, // "2026-27"
    longFull: `${startYear}-${startYear + 1}`, // "2026-2027" (OhioVarsity style)
  };
}

export const inSchoolYear = (iso, sy) => Boolean(iso) && iso >= sy.start && iso <= sy.end;

/** Year for a month/day that has no year, using the school year (Aug–Dec = start year, Jan–Jul = next). */
export function yearFor(month, sy) {
  return month >= 8 ? sy.startYear : sy.startYear + 1;
}

/** "YYYY-MM-DD" from labels such as "FRI 8/21/2026", "Fri Aug 21, 2026" or "Aug. 21, 2026Friday". '' if no year. */
export function toIso(label) {
  const text = clean(label);
  let m = text.match(/(\d{1,2})\/(\d{1,2})\/(\d{2,4})/);
  if (m) {
    const y = Number(m[3].length === 2 ? `20${m[3]}` : m[3]);
    return `${y}-${pad(m[1])}-${pad(m[2])}`;
  }
  m = text.match(/\b(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\.?\s+(\d{1,2}),?\s+(\d{4})/i);
  if (m) return `${m[3]}-${pad(MONTHS.indexOf(m[1].toLowerCase()) + 1)}-${pad(m[2])}`;
  return '';
}

export function labelFromIso(iso) {
  const d = new Date(`${iso}T12:00:00Z`);
  return d
    .toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' })
    .replace(/^(\w{3}),\s/, '$1 ');
}

/* -------------------------------------------------------------------- results */

/** Always "W 36-34" with Nordonia's score first. Some sources list the winning score first, so scores are reordered to match the W / L letter. */
export function normalizeResult(text) {
  const m = clean(text).match(/\b([WLT])\s*(\d{1,3})\s*[-–:]\s*(\d{1,3})\b/i);
  if (!m) return '';
  const letter = m[1].toUpperCase();
  let a = Number(m[2]);
  let b = Number(m[3]);
  if ((letter === 'L' && a > b) || (letter === 'W' && a < b)) [a, b] = [b, a];
  return `${letter} ${a}-${b}`;
}

/* ---------------------------------------------------------------- opponents */

const norm = (s) => clean(s).toLowerCase().replace(/[^a-z0-9]/g, '');
const initials = (s) => clean(s).split(/[^A-Za-z0-9]+/).filter(Boolean).map((w) => w[0].toLowerCase()).join('');

/** Strips rankings, asterisks and generic words so "Orange High School / Brady Middle School" -> "Orange". */
export function cleanOpponent(name) {
  let s = clean(name)
    .replace(/\\?\*+/g, '')
    .replace(/^\d{1,2}\s+(?=[A-Za-z])/, '') // rank prefix: "15 Riverside"
    .replace(/\s*\/\s*.*$/, '') // "Orange High School / Brady Middle School"
    .replace(/\b(High School|Schools?|City Schools|Local|Middle School)\b/gi, '')
    .replace(/\s+/g, ' ')
    .trim();
  return s || clean(name);
}

const isAbbreviation = (s) => /^[A-Z0-9&.]{2,7}$/.test(clean(s));

/** True when two opponent names plausibly refer to the same school ("BBHHS" ~ "Brecksville-Broadview Heights"). */
export function sameOpponent(a, b) {
  const x = norm(a);
  const y = norm(b);
  if (!x || !y) return false;
  if (x === y) return true;
  if (x.length >= 3 && y.includes(x)) return true;
  if (y.length >= 3 && x.includes(y)) return true;
  const ix = initials(a);
  const iy = initials(b);
  if (ix.length >= 3 && (y === ix || y.startsWith(ix) || ix.startsWith(y))) return true;
  if (iy.length >= 3 && (x === iy || x.startsWith(iy) || iy.startsWith(x))) return true;
  return false;
}

/* ------------------------------------------------------------------- parsers */

const TIME_RE = /\b(\d{1,2}(?::\d{2})?\s*[ap]\.?m\.?)/i;
const GENERIC = /^(opponent|date|result|watch|game info|match info|tickets|series|time|location)$/i;

function baseEvent(name, source, iso, extra) {
  return {
    isoDate: iso,
    dateLabel: labelFromIso(iso),
    time: '',
    opponent: '',
    home: false,
    venue: '',
    status: 'Scheduled',
    result: '',
    directionsUrl: '',
    streamUrl: '',
    sourceUrl: '',
    sourceName: source,
    level: '',
    ...extra,
  };
}

/** Does the page belong to this school year, and is it the right (boys/girls) team? */
export function pageMatchesSeason(text, sy, teamName = '') {
  const t = String(text || '');
  const hasCurrent = t.includes(sy.short) || t.includes(sy.long) || t.includes(sy.longFull);
  if (!hasCurrent) {
    const other = t.match(/\b(\d{2})-(\d{2})\b/g)?.find((x) => Number(x.slice(3)) === Number(x.slice(0, 2)) + 1);
    return { ok: false, reason: other ? `page is for the ${other} season` : 'season could not be confirmed' };
  }
  if (/^Girls /i.test(teamName) && /Varsity Boys/i.test(t) && !/Varsity Girls/i.test(t)) return { ok: false, reason: 'boys page for a girls team' };
  if (/^Boys /i.test(teamName) && /Varsity Girls/i.test(t) && !/Varsity Boys/i.test(t)) return { ok: false, reason: 'girls page for a boys team' };
  return { ok: true };
}

/**
 * MaxPreps schedule table rows: ["8/21 7:00pm", "vs Stow-Munroe Falls", "W 36-34", "", "Box Score"].
 * Dates have no year, so the year comes from the school year (the page must also say it is the current season).
 */
export function parseMaxPreps(rows, pageText, sy, url, teamName) {
  const check = pageMatchesSeason(pageText, sy, teamName);
  if (!check.ok) return { events: [], reason: check.reason };

  const events = [];
  for (const row of rows || []) {
    const cells = row.map(clean).filter(Boolean);
    if (!cells.length || cells.every((c) => GENERIC.test(c))) continue;
    const dateCell = cells[0].match(/^(\d{1,2})\/(\d{1,2})\b/);
    if (!dateCell) continue;
    const month = Number(dateCell[1]);
    const day = Number(dateCell[2]);
    const oppCell = cells.find((c, i) => i > 0 && /^(vs\.?|@)\s*\S/i.test(c));
    if (!oppCell) continue;
    const opponent = cleanOpponent(oppCell.replace(/^(vs\.?|@)\s*/i, ''));
    if (!opponent) continue;
    const iso = `${yearFor(month, sy)}-${pad(month)}-${pad(day)}`;
    const resultCell = cells.find((c) => /^[WLT]\s*\d/i.test(c));
    const result = resultCell ? normalizeResult(resultCell) : '';
    events.push(
      baseEvent(teamName, 'MaxPreps', iso, {
        time: cells[0].match(TIME_RE)?.[1]?.replace(/([ap])m/i, (_, x) => ` ${x.toUpperCase()}M`).replace(/\s+/g, ' ').trim() || '',
        opponent,
        home: /^vs/i.test(oppCell),
        status: result ? 'Final' : 'Scheduled',
        result,
        streamUrl: cells.some((c) => /watch/i.test(c)) ? url : '',
        sourceUrl: url,
      }),
    );
  }
  return { events };
}

/**
 * OhioVarsity schedule rows: ["Aug. 21, 2026Friday", "vs Stow", "1-0", "W 36-34", "7:00 PM", "Aurora"].
 * Dates carry the full year, and the location column is useful for venues.
 */
export function parseOhioVarsity(rows, pageText, sy, url, teamName) {
  const t = String(pageText || '');
  if (!(t.includes(sy.longFull) || t.includes(sy.long))) {
    return { events: [], reason: /20\d\d-20\d\d/.test(t) ? 'page is for another season' : 'season could not be confirmed' };
  }
  const events = [];
  for (const row of rows || []) {
    const cells = row.map(clean).filter(Boolean);
    const iso = toIso(cells[0] || '');
    if (!iso) continue;
    const oppIdx = cells.findIndex((c, i) => i > 0 && /^(vs\.?|@)\s*\S/i.test(c));
    if (oppIdx < 0) continue;
    const oppCell = cells[oppIdx];
    const opponent = cleanOpponent(oppCell.replace(/^(vs\.?|@)\s*/i, ''));
    if (!opponent) continue;
    const resultCell = cells.find((c) => /^[WLT]\s*\d/i.test(c));
    const result = resultCell ? normalizeResult(resultCell) : '';
    const time = cells.find((c) => /^\d{1,2}:\d{2}\s*[AP]M$/i.test(c)) || '';
    const location = cells[cells.length - 1];
    const venue = location && !TIME_RE.test(location) && !/^[WLT]\s*\d/i.test(location) && !/^\d+-\d+$/.test(location) && location !== oppCell
      ? clean(location.replace(/\bWatch\b/i, '')) : '';
    events.push(
      baseEvent(teamName, 'OhioVarsity', iso, {
        time,
        opponent,
        home: /^vs/i.test(oppCell),
        venue,
        status: result ? 'Final' : 'Scheduled',
        result,
        sourceUrl: url,
      }),
    );
  }
  return { events };
}

/**
 * JoeEitel.com weekly statewide football scoreboard (plain text, one game per line):
 * "2026-10-09     7pm Brecksville-Broadview Heights (Broadview Heights) 21 at Nordonia (Macedonia) 27 OT1"
 * Only Nordonia (Macedonia, Ohio) lines are used. Scores are listed visitor first; we convert to Nordonia first.
 */
const JOE_LINE = /^(\d{4}-\d{2}-\d{2})\s+(\d{1,2}(?::\d{2})?[ap]m)?\s*(.+?) \(([^)]*)\)(?: \[([^\]]+)\])? ?(\d+|\*{3})? (at|vs) (.+?) \(([^)]*)\)(?: \[([^\]]+)\])? ?(\d+|\*{3}|cancel)?(?: (OT\d+))?$/;

export function parseJoeEitel(text, sy, url, teamName = 'Football') {
  const isNordonia = (name, city, state) => clean(name) === 'Nordonia' && clean(city) === 'Macedonia' && !state;
  const events = [];
  for (const raw of String(text || '').split('\n')) {
    const line = raw.trim();
    if (!line.includes('Nordonia (Macedonia)')) continue;
    const m = line.match(JOE_LINE);
    if (!m) continue;
    const [, iso, time, vName, vCity, vState, vScore, kind, hName, hCity, hState, hScore, ot] = m;
    const nordoniaHome = isNordonia(hName, hCity, hState);
    const nordoniaAway = isNordonia(vName, vCity, vState);
    if (!nordoniaHome && !nordoniaAway) continue;
    const ours = nordoniaHome ? hScore : vScore;
    const theirs = nordoniaHome ? vScore : hScore;
    const opponent = cleanOpponent(nordoniaHome ? vName : hName);
    const cancelled = hScore === 'cancel' || vScore === 'cancel';
    let result = '';
    if (/^\d+$/.test(ours || '') && /^\d+$/.test(theirs || '')) {
      const a = Number(ours);
      const b = Number(theirs);
      result = `${a > b ? 'W' : a < b ? 'L' : 'T'} ${a}-${b}`;
    }
    const t = time?.match(/^(\d{1,2})(?::(\d{2}))?([ap])m$/i);
    events.push(
      baseEvent(teamName, 'JoeEitel.com', iso, {
        time: t ? `${t[1]}:${t[2] || '00'} ${t[3].toUpperCase()}M` : '',
        opponent,
        home: nordoniaHome && kind === 'at',
        status: cancelled ? 'Cancelled' : result ? 'Final' : 'Scheduled',
        result,
        sourceUrl: url,
        overtime: Boolean(ot),
      }),
    );
  }
  return events;
}

/** Candidate OhioVarsity team-page URLs for a sport (tried in order; failures are skipped). */
export function ohioVarsityCandidates(sportName) {
  const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
  const list = [`nordonia-${slug(sportName)}`];
  if (/^Boys /.test(sportName)) list.push(`nordonia-${slug(sportName.slice(5))}`);
  return [...new Set(list)].slice(0, 2).map((s) => `https://www.ohiovarsity.com/tag/${s}/`);
}

/* --------------------------------------------------------------------- merge */

const FINISHED = /final|completed|forfeit/i;

/**
 * Combine events from several sources. `lists` is ordered best-source-first
 * ([{name, events}]). Same game = same date + matching opponent. Blank fields are filled
 * from lower-priority sources; if two sources report different scores the game is flagged
 * (resultConflict) and the higher-priority score is kept.
 */
export function mergeEvents(lists) {
  const merged = [];
  for (const { name: source, events } of lists) {
    for (const ev of events || []) {
      if (!ev.isoDate) continue;
      let match = merged.find((m) => m.isoDate === ev.isoDate && m._names.some((n) => sameOpponent(n, ev.opponent)));
      // Same date + same score is practically always the same game even when names differ.
      if (!match && ev.result) match = merged.find((m) => m.isoDate === ev.isoDate && m.result && m.result === ev.result);
      if (!match) {
        merged.push({ ...ev, sources: [source], _names: [ev.opponent], _byName: { [source]: ev.opponent } });
        continue;
      }
      if (!match.sources.includes(source)) match.sources.push(source);
      match._names.push(ev.opponent);
      match._byName[source] = ev.opponent;
      for (const key of ['time', 'venue', 'streamUrl', 'directionsUrl', 'level']) if (!match[key] && ev[key]) match[key] = ev[key];
      if (!match.opponentLogo && ev.opponentLogo) match.opponentLogo = ev.opponentLogo;
      if (ev.result) {
        if (!match.result) {
          match.result = ev.result;
          match.status = 'Final';
          match.supplementalSourceUrl = ev.sourceUrl;
        } else if (match.result !== ev.result) {
          match.resultConflict = true;
          (match.alternateResults ||= []).push({ source, result: ev.result });
        }
      }
      if (/cancel|postpon/i.test(ev.status || '') && !FINISHED.test(match.status || '') && !match.result) {
        match.status = ev.status;
        match.statusSource = source;
      }
    }
  }
  return merged.map(({ _names, _byName, ...e }) => {
    // Friendliest opponent name: MaxPreps / official-site short names beat abbreviations and truncated names.
    const order = ['Nordonia Athletics', 'Nordonia Track & Field site', 'MileSplit', 'Athletic.net', 'MaxPreps', 'OhioVarsity', 'JoeEitel.com'];
    const options = order.map((s) => _byName[s]).filter(Boolean);
    const full = options.find((n) => !isAbbreviation(n));
    return { ...e, opponent: full || options[0] || e.opponent };
  });
}

/** Keep only events inside the school year, give each a stable id, and sort by date. */
export function finalizeEvents(events, sportSlug, sy) {
  const inYear = events.filter((e) => inSchoolYear(e.isoDate, sy));
  inYear.sort((a, b) => (a.isoDate === b.isoDate ? String(a.time).localeCompare(String(b.time)) : a.isoDate.localeCompare(b.isoDate)));
  const perDate = {};
  return inYear.map((e) => {
    const n = (perDate[e.isoDate] = (perDate[e.isoDate] || 0) + 1);
    return { ...e, id: `${sportSlug}-${e.isoDate}${n > 1 ? `-${n}` : ''}` };
  });
}


/* ------------------------------------------------- Nordonia-specific parsers */

const MON = '(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\\.?';
const LEVEL_RE = /^(varsity|jv|junior varsity|freshman|reserve|9th|c team|b team|middle school)\b/i;
const OTHER_GENERIC = /^(home|away|neutral|watch|tickets?|directions|details?|preview|recap|box score|tbd|scheduled|final|info|more|map)$/i;
const VENUE_RE = /(stadium|field|gym|gymnasium|arena|pool|rink|course|high school|park|center|centre|lanes|ice|natatorium|fieldhouse|club|complex|academy)/i;

/** ISO date from loose labels. Month/day labels with no year use the school year. '' when no date is found. */
export function isoFromLoose(str, sy) {
  const text = clean(str);
  const full = toIso(text);
  if (full) return full;
  let m = text.match(/\b(\d{1,2})\/(\d{1,2})\b(?!\/)/);
  if (m && Number(m[1]) >= 1 && Number(m[1]) <= 12) return `${yearFor(Number(m[1]), sy)}-${pad(m[1])}-${pad(m[2])}`;
  m = text.match(new RegExp(`\\b${MON}\\s+(\\d{1,2})\\b`, 'i'));
  if (m) {
    const mo = MONTHS.indexOf(m[1].toLowerCase()) + 1;
    return `${yearFor(mo, sy)}-${pad(mo)}-${pad(m[2])}`;
  }
  return '';
}

/** "W 42-0", "Won 42-0", "Lost 7-40", "L, 7-40" -> "W 42-0" (Nordonia first). */
export function looseResult(str) {
  const m = clean(str).match(/\b(W|L|T|Won|Lost|Loss|Win|Tied?)\b[:,\s]*(\d{1,3})\s*[-–:]\s*(\d{1,3})\b/i);
  if (!m) return '';
  return normalizeResult(`${m[1][0].toUpperCase()} ${m[2]}-${m[3]}`);
}

function eventFromCells(cells, sy, url, source, teamName, isMeet) {
  const list = cells.map(clean).filter(Boolean);
  const dateCell = list.find((c) => isoFromLoose(c, sy));
  if (!dateCell) return null;
  const iso = isoFromLoose(dateCell, sy);
  const joined = list.join(' · ');
  const result = looseResult(joined);
  const cancelled = /\b(cancel+ed|postponed)\b/i.test(joined);
  const time = joined.match(TIME_RE)?.[1]?.replace(/\s*([ap])\.?m\.?/i, (_, x) => ` ${x.toUpperCase()}M`).trim() || '';

  const prefixed = list.find((c) => /^(vs\.?|versus|at|@)\s+\S/i.test(c) && c !== dateCell);
  let opponent = '';
  let home = false;
  if (prefixed) {
    home = /^(vs\.?|versus)/i.test(prefixed);
    opponent = cleanOpponent(prefixed.replace(/^(vs\.?|versus|at|@)\s+/i, '').replace(/\b(Home|Away)\b.*$/i, ''));
  } else {
    const cand = list.find((c) => c !== dateCell && !OTHER_GENERIC.test(c) && !LEVEL_RE.test(c) && !TIME_RE.test(c) && !looseResult(c) && !GENERIC.test(c) && /[A-Za-z]{3,}/.test(c) && !isoFromLoose(c, sy));
    opponent = cand ? (isMeet ? clean(cand) : cleanOpponent(cand)) : '';
    home = list.some((c) => /^home$/i.test(c));
  }
  if (!opponent) return null;
  // Multi-team events (invitationals, classics, tournaments) read as the event name, with no "vs / at".
  const meetLike = !prefixed && (Boolean(isMeet) || MEET_WORDS.test(opponent));
  if (meetLike) home = false;
  const venue = clean(list.find((c) => c !== dateCell && !c.includes(opponent) && VENUE_RE.test(c) && !LEVEL_RE.test(c) && !looseResult(c) && c.length < 80) || '');
  const level = list.find((c) => LEVEL_RE.test(c)) || '';
  return baseEvent(teamName, source, iso, {
    time,
    opponent,
    home,
    venue,
    level: clean(level).slice(0, 24),
    meet: meetLike,
    status: cancelled ? (/postponed/i.test(joined) ? 'Postponed' : 'Cancelled') : result ? 'Final' : 'Scheduled',
    result,
    streamUrl: /\b(watch|live stream|nfhs)\b/i.test(joined) ? url : '',
    sourceUrl: url,
  });
}

/**
 * Generic schedule parser for the Nordonia athletics sites (nordoniaknightsathletics.org and 52306.digitalsports.com).
 * Works on table rows when the page has them, otherwise on date-led blocks of text. Best effort: it never invents
 * data, and rows it cannot read are skipped.
 */
export function parseSchoolSite(rows, pageText, sy, url, teamName, isMeet = false, source = 'Nordonia Athletics') {
  const out = [];
  const seen = new Set();
  const push = (ev) => {
    if (!ev) return;
    const key = `${ev.isoDate}|${ev.opponent.toLowerCase()}|${ev.level}`;
    if (seen.has(key)) return;
    seen.add(key);
    out.push(ev);
  };
  for (const row of rows || []) push(eventFromCells(row, sy, url, source, teamName, isMeet));
  if (!out.length) {
    const lines = String(pageText || '').split(/\n+/).map(clean).filter(Boolean);
    const dateIdx = [];
    lines.forEach((l, i) => { if (isoFromLoose(l, sy) && l.length < 60) dateIdx.push(i); });
    dateIdx.forEach((start, n) => {
      const end = Math.min(dateIdx[n + 1] ?? lines.length, start + 12);
      push(eventFromCells(lines.slice(start, end), sy, url, source, teamName, isMeet));
    });
  }
  return { events: out, reason: out.length ? '' : 'no schedule rows recognised' };
}

/**
 * Nordonia Track & Field Google Site home page. Lines look like
 *   "5/12/26 - 5/14/26 - Suburban League Meet (North Royalton)"   or   "12.06.25 - Tiffin University Winter Track Kickoff".
 * Sections are headed "2026 Outdoor Track Results" / "2026 Indoor Track Results".
 * Returns { outdoor: [...], indoor: [...] } meet events with a link to the posted results.
 */
export function parseTrackSite(text, links, sy, url) {
  const outdoor = [];
  const indoor = [];
  let kind = '';
  const dateRe = '(\\d{1,2})[./](\\d{1,2})[./](\\d{2,4})';
  const lineRe = new RegExp(`^${dateRe}(?:\\s*(?:-|&|–)\\s*${dateRe})?\\s*-\\s*(.+)$`);
  for (const raw of String(text || '').split('\n')) {
    const line = clean(raw);
    const h = line.match(/(\d{4})\s+(Outdoor|Indoor)\s+Track Results/i);
    if (h) { kind = h[2].toLowerCase(); continue; }
    const m = line.match(lineRe);
    if (!m || !kind) continue;
    const y = m[3].length === 2 ? `20${m[3]}` : m[3];
    const iso = `${y}-${pad(m[1])}-${pad(m[2])}`;
    let name = clean(m[7]);
    let venue = '';
    let status = 'Completed — results posted';
    const paren = name.match(/\(([^)]*)\)\s*$/);
    if (paren) {
      name = clean(name.slice(0, paren.index));
      if (/cancel|rain|postpone|weather/i.test(paren[1])) status = /postpone/i.test(paren[1]) ? 'Postponed' : 'Cancelled';
      else venue = clean(paren[1]);
    }
    if (/cancel|postpone/i.test(name)) status = /postpone/i.test(name) ? 'Postponed' : 'Cancelled';
    const link = (links || []).find((l) => l.text && clean(l.text).toLowerCase().startsWith(name.toLowerCase().slice(0, 18)) && /nordonia-track-and-field/.test(l.href));
    const ev = baseEvent('Track', 'Nordonia Track & Field site', iso, {
      opponent: name,
      venue,
      meet: true,
      status,
      sourceUrl: link?.href || url,
    });
    (kind === 'indoor' ? indoor : outdoor).push(ev);
  }
  return { outdoor, indoor };
}

const MEET_WORDS = /(invitational|relays?|classic|meet|championships?|open|qualifier|duals?|league|district|regional|state|scrimmage|kickoff|challenge|tri-?meet|quad|showcase|series|festival|jamboree)/i;

/** Meet names from team pages such as Athletic.net / MileSplit (date line followed by, or followed by, a meet name). */
export function parseMeetList(text, sy, url, source) {
  const lines = String(text || '').split('\n').map(clean).filter(Boolean);
  const re = new RegExp(`^(?:(?:Mon|Tue|Wed|Thu|Fri|Sat|Sun)[a-z]*,?\\s+)?${MON}\\s+(\\d{1,2})(?:\\s*[-–]\\s*(?:[A-Za-z]{3,9}\\s+)?\\d{1,2})?(?:,?\\s+(\\d{4}))?\\s*(?:[-–:·|]\\s*)?(.*)$`, 'i');
  const events = [];
  const seen = new Set();
  for (let i = 0; i < lines.length; i++) {
    const m = lines[i].match(re);
    if (!m) continue;
    const mo = MONTHS.indexOf(m[1].toLowerCase()) + 1;
    const year = m[3] ? Number(m[3]) : yearFor(mo, sy);
    let name = clean(m[4]);
    if (name.length < 4) name = lines[i + 1] || '';
    if (name.length < 4 || name.length > 90 || !MEET_WORDS.test(name)) continue;
    const iso = `${year}-${pad(mo)}-${pad(m[2])}`;
    const key = `${iso}|${name.toLowerCase()}`;
    if (seen.has(key)) continue;
    seen.add(key);
    events.push(baseEvent('', source, iso, { opponent: name, meet: true, status: 'Scheduled', sourceUrl: url }));
  }
  return events;
}

/* -------------------------------------------- Nordonia events page (all teams) */

const BG = (b, g) => ({ boys: b, girls: g });
const SPORT_KEYS = [
  { re: /\bindoor\s+track(?:\s+(?:and|&)\s+field)?/i, any: ['Indoor Track'] },
  { re: /\bcross[\s-]*country\b|\bxc\b/i, ...BG(['Boys Cross Country'], ['Girls Cross Country']) },
  { re: /\btrack(?:\s+(?:and|&)\s+field)?/i, ...BG(['Boys Track and Field'], ['Girls Track and Field']) },
  { re: /\bfootball\b/i, any: ['Football'] },
  { re: /\bsoccer\b/i, ...BG(['Boys Soccer'], ['Girls Soccer']) },
  { re: /\bgolf\b/i, ...BG(['Boys Golf'], ['Girls Golf']) },
  { re: /\btennis\b/i, ...BG(['Boys Tennis'], ['Girls Tennis']) },
  { re: /\bvolleyball\b/i, ...BG(['Boys Volleyball'], ['Girls Volleyball']), volleyball: true },
  { re: /\bbasketball\b/i, ...BG(['Boys Basketball'], ['Girls Basketball']) },
  { re: /\bbowling\b/i, ...BG(['Boys Bowling'], ['Girls Bowling']) },
  { re: /\bhockey\b/i, any: ['Ice Hockey'] },
  { re: /\bswim(?:ming)?(?:\s+(?:and|&)\s+diving)?\b|\bdiving\b/i, ...BG(['Boys Swimming'], ['Girls Swimming']) },
  { re: /\bwrestling\b/i, ...BG(['Boys Wrestling'], ['Girls Wrestling']) },
  { re: /\bbaseball\b/i, any: ['Boys Baseball'] },
  { re: /\bsoftball\b/i, any: ['Softball'] },
];

/** Which Nordonia teams does an events-page entry belong to? ("Varsity Girls Basketball vs Hudson" -> ['Girls Basketball']) */
export function teamsFromText(text, iso = '', names = null) {
  const t = String(text || '');
  const key = SPORT_KEYS.find((k) => k.re.test(t));
  if (!key) return [];
  let out;
  if (key.any) out = key.any;
  else {
    const girls = /\b(girls?|women'?s?)\b/i.test(t);
    const boys = /\b(boys?|men'?s?)\b/i.test(t);
    if (girls && !boys) out = key.girls;
    else if (boys && !girls) out = key.boys;
    else if (key.volleyball && iso) { const mo = Number(iso.slice(5, 7)); out = mo >= 8 && mo <= 11 ? key.girls : key.boys; }
    else out = [...key.boys, ...key.girls];
  }
  return names ? out.filter((n) => names.has(n)) : out;
}

const SPORT_WORDS = new RegExp(SPORT_KEYS.map((k) => k.re.source).join('|'), 'i');

/** Splits "Varsity Boys Basketball vs Hudson" into a level cell and an opponent cell. */
function splitTeamCell(cell) {
  const c = clean(cell);
  const m = c.match(SPORT_WORDS);
  if (!m) return [c];
  const prefix = c.slice(0, m.index);
  let rest = clean(c.slice(m.index + m[0].length).replace(/^\s*(?:and|&)\s+(?:field|diving)\b/i, ''));
  const out = [];
  const lvl = prefix.match(/\b(varsity|jv|junior varsity|freshman|reserve|9th grade|c team|b team)\b/i);
  if (lvl) out.push(lvl[1]);
  const visitorFirst = rest.match(/^(.+?)\s+(?:at|@)\s+nordonia\b/i);
  if (visitorFirst) rest = `vs ${visitorFirst[1]}`;
  else rest = rest.replace(/^[-–:·|,]?\s*nordonia(?:\s+knights?)?\s+(?=(?:vs\.?|at|@)\s)/i, '').replace(/^[-–:·|,]\s*/, '');
  if (rest) out.push(rest);
  return out;
}

/**
 * Entries from https://nordoniaknightsathletics.org/events (the school's all-teams calendar).
 * Returns Map(teamName -> events). Each entry is assigned to its team(s) by the sport/gender words in its title;
 * entries that are not athletics (no sport word) are ignored.
 */
export function parseEventsPage(rows, pageText, sy, url, teamNames, meetOnlyNames = new Set()) {
  const names = new Set(teamNames);
  const blocks = [];
  const dated = (rows || []).filter((r) => r.some((c) => isoFromLoose(c, sy)));
  if (dated.length) blocks.push(...dated);
  else {
    const lines = String(pageText || '').split(/\n+/).map(clean).filter(Boolean);
    const idx = [];
    lines.forEach((l, i) => { if (isoFromLoose(l, sy) && l.length < 60) idx.push(i); });
    idx.forEach((start, n) => blocks.push(lines.slice(start, Math.min(idx[n + 1] ?? lines.length, start + 12))));
  }
  const byTeam = new Map();
  const seen = new Set();
  for (const block of blocks) {
    const cells = block.map(clean).filter(Boolean);
    const iso = cells.map((c) => isoFromLoose(c, sy)).find(Boolean) || '';
    const teams = teamsFromText(cells.join(' | '), iso, names);
    if (!teams.length) continue;
    const split = cells.flatMap(splitTeamCell);
    for (const team of teams) {
      const ev = eventFromCells(split, sy, url, 'Nordonia Athletics', team, meetOnlyNames.has(team));
      if (!ev) continue;
      const key = `${team}|${ev.isoDate}|${ev.opponent.toLowerCase()}|${ev.level}`;
      if (seen.has(key)) continue;
      seen.add(key);
      byTeam.set(team, [...(byTeam.get(team) || []), ev]);
    }
  }
  return byTeam;
}
