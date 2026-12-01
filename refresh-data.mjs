// Collects Nordonia Knights athletics data and writes data.json (run by the GitHub workflow every hour).
// Source priority: nordoniaknightsathletics.org (primary) > 52306.digitalsports.com > Nordonia Track & Field site
// > Athletic.net > MaxPreps > JoeEitel.com (football scores). Missing information stays missing; nothing is invented.
import { chromium } from 'playwright';
import fs from 'node:fs/promises';
import { SPORTS, SPORT_NAMES, MAXPREPS, MILESPLIT_TEAM } from './sports.mjs';
import {
  schoolYear, inSchoolYear, toIso, sameOpponent, parseMaxPreps, parseJoeEitel, parseSchoolSite,
  parseTrackSite, parseMeetList, parseEventsPage, pageMatchesSeason, mergeEvents, finalizeEvents,
} from './season.mjs';

const DEADLINE = Date.now() + 28 * 60 * 1000; // stop visiting pages after 28 minutes so the run always finishes and saves
const SY = schoolYear();
console.log(`School year ${SY.long}: ${SY.start} to ${SY.end}`);

const PRIMARY = 'https://nordoniaknightsathletics.org/';
const EVENTS_URL = 'https://nordoniaknightsathletics.org/events';
const DIGITAL = 'https://52306.digitalsports.com/';
const TRACK_SITE = 'https://sites.google.com/a/nordoniaschools.org/nordonia-track-and-field/home';
const ATHLETIC_XC = `https://www.athletic.net/team/7875/cross-country/${SY.startYear}`;
const ATHLETIC_TRACK = `https://www.athletic.net/team/7875/track-and-field-outdoor/${SY.startYear + 1}`;
const ATHLETIC_INDOOR = `https://www.athletic.net/team/7875/track-and-field-indoor/${SY.startYear + 1}`;
const MILESPLIT = MILESPLIT_TEAM;

const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
const norm = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');
const clean = (s) => (s || '').replace(/\s+/g, ' ').trim();

const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({
  viewport: { width: 1440, height: 1000 },
  userAgent: 'Mozilla/5.0 (compatible; NordoniaKnightsAthletics/1.0; public school schedule reader)',
});
const failures = [];
const snapshot = { pages: {} };

async function readPage(url) {
  if (Date.now() > DEADLINE) { failures.push({ url, error: 'time budget reached' }); return { text: '', links: [], rows: [], images: [] }; }
  const page = await context.newPage();
  try {
    for (let attempt = 1; ; attempt++) {
      try {
        const resp = await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 35000 });
        if (resp && resp.status() >= 400) failures.push({ url, error: `HTTP ${resp.status()}` });
        break;
      }
      catch (err) { if (attempt >= 2) throw err; await page.waitForTimeout(2500); }
    }
    await page.waitForTimeout(3200);
    return await page.evaluate(() => ({
      title: document.title,
      text: (document.body?.innerText || '').slice(0, 140000),
      links: [...document.querySelectorAll('a[href]')].map((a) => ({ text: (a.innerText || a.getAttribute('aria-label') || '').trim(), href: a.href })).filter((x) => x.href),
      rows: [...document.querySelectorAll('tr')].map((tr) => [...tr.querySelectorAll('th,td')].map((c) => (c.innerText || '').trim()).filter(Boolean)).filter((r) => r.length),
      images: [...document.images].map((i) => ({ alt: (i.alt || '').trim(), src: i.currentSrc || i.src })).filter((i) => i.src && i.alt),
    }));
  } catch (e) {
    console.warn('Could not read', url, e.message);
    failures.push({ url, error: String(e.message).slice(0, 160) });
    return { text: '', links: [], rows: [], images: [] };
  } finally { await page.close(); }
}

/** Reads a site's sport menu and returns each team's Schedule / Roster links. */
async function discover(url) {
  if (Date.now() > DEADLINE) return [];
  const page = await context.newPage();
  try {
    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 35000 });
    await page.waitForTimeout(3500);
    const found = await page.evaluate(() => {
      const isSched = (a) => /^schedule$/i.test((a.textContent || '').trim());
      const heads = [...document.querySelectorAll('*')].filter((el) => el.children.length === 0 && /^(Boys|Girls|Mixed)$/i.test((el.textContent || '').trim()));
      const out = [];
      for (const a of [...document.querySelectorAll('a[href]')].filter(isSched)) {
        let gender = '';
        for (const h of heads) { if (h.compareDocumentPosition(a) & Node.DOCUMENT_POSITION_FOLLOWING) gender = h.textContent.trim(); else break; }
        let node = a;
        while (node.parentElement) {
          const p = node.parentElement;
          if ([...p.querySelectorAll('a')].filter(isSched).length > 1) break;
          node = p;
        }
        const label = [...node.querySelectorAll('a')].map((x) => (x.textContent || '').trim()).find((t) => t && !/^(schedule|roster|news)$/i.test(t));
        const sport = (label || (node.textContent || '').replace(/(Schedule|Roster|News)/gi, ' ')).replace(/\s+/g, ' ').trim();
        const roster = [...node.querySelectorAll('a[href]')].find((x) => /^roster$/i.test((x.textContent || '').trim()))?.href || '';
        out.push({ gender, sport, schedule: a.href, roster });
      }
      return out;
    });
    return found.map((f) => ({ ...f, gender: f.gender || (/girls/i.test(f.schedule) ? 'Girls' : /boys/i.test(f.schedule) ? 'Boys' : '') }));
  } catch (e) {
    console.warn('Could not read menu', url, e.message);
    failures.push({ url, error: String(e.message).slice(0, 160) });
    return [];
  } finally { await page.close(); }
}

/** Finds team schedule pages on the primary site by URL pattern: /teams/<team>/<level>-<id>/schedule. */
async function discoverTeamPages(urls) {
  const map = new Map(); // team slug -> [{ level, schedule }]
  for (const url of urls) {
    const pg = await readPage(url);
    for (const { href } of pg.links) {
      const m = href.match(/\/teams\/([a-z0-9-]+)\/([a-z0-9-]+)\/schedule\/?$/i);
      if (!m) continue;
      const list = map.get(m[1].toLowerCase()) || [];
      if (!list.some((x) => x.schedule === href)) list.push({ level: m[2].toLowerCase(), schedule: href });
      map.set(m[1].toLowerCase(), list);
    }
  }
  for (const list of map.values()) list.sort((a, b) => (/^varsity/.test(a.level) ? 0 : 1) - (/^varsity/.test(b.level) ? 0 : 1));
  return map;
}

/**
 * The school's all-teams events calendar: a major source for upcoming events. Reads the page and follows its
 * "next" pagination (up to 10 pages), assigning each entry to its team(s) by the sport and gender in its title.
 */
async function readEventsCalendar() {
  const byTeam = new Map();
  const tried = new Set();
  let url = EVENTS_URL;
  const meetOnly = new Set(SPORTS.filter((s) => s.meetOnly).map((s) => s.name));
  for (let i = 0; i < 10 && url && !tried.has(url); i++) {
    tried.add(url);
    const pg = await readPage(url);
    snapshot.pages[`events-calendar|${i + 1}`] = (pg.text || '').slice(0, 3000);
    const found = parseEventsPage(pg.rows, pg.text, SY, url, SPORT_NAMES, meetOnly);
    for (const [team, evs] of found) byTeam.set(team, [...(byTeam.get(team) || []), ...evs]);
    const next = pg.links.find((l) => /^(next|older|newer|›|»|>|next page)\b/i.test((l.text || '').trim()) && l.href.startsWith(PRIMARY) && !tried.has(l.href));
    url = next?.href || '';
  }
  return byTeam;
}

/** MileSplit loads its team schedule with scripts; pick the sport from the dropdown, then read what appears. */
const mileSplitCache = new Map();
async function readMileSplit(label) {
  if (mileSplitCache.has(label)) return mileSplitCache.get(label);
  let events = [];
  if (Date.now() < DEADLINE) {
    const page = await context.newPage();
    try {
      await page.goto(MILESPLIT, { waitUntil: 'domcontentloaded', timeout: 35000 });
      await page.waitForTimeout(3500);
      for (const sel of await page.$$('select')) {
        const labels = await sel.evaluate((el) => [...el.options].map((o) => o.textContent.trim()));
        if (labels.includes(label)) { await sel.selectOption({ label }); await page.waitForTimeout(3500); break; }
      }
      const text = await page.evaluate(() => {
        const h = [...document.querySelectorAll('h4,h3,h2')].find((x) => /^schedule$/i.test(x.textContent.trim()));
        const box = h?.closest('section,div') || document.body;
        return box.innerText || '';
      });
      snapshot.pages[`milesplit|${label}`] = text.slice(0, 2500);
      events = parseMeetList(text, SY, MILESPLIT, 'MileSplit');
    } catch (e) {
      failures.push({ url: MILESPLIT, error: String(e.message).slice(0, 160) });
    } finally { await page.close(); }
  }
  mileSplitCache.set(label, events);
  return events;
}

function linkFor(found, sport) {
  const wanted = norm(sport.site);
  const hits = found.filter((f) => {
    const n = norm(f.sport);
    const same = n === wanted || (sport.name === 'Indoor Track' && /indoortrack/.test(n));
    if (!same) return false;
    if (sport.name === 'Indoor Track' || !f.gender) return true;
    return f.gender.toLowerCase() === sport.gender.toLowerCase();
  });
  return hits[0] || null;
}

function tableRoster(rows) {
  const out = [];
  for (const r of rows) {
    const cells = r.map(clean).filter(Boolean);
    if (cells.length < 2 || cells.some((c) => /^(player|name|roster|number|grade|position)$/i.test(c))) continue;
    const name = cells.find((c) => /^[A-Z][A-Za-z.'’-]+(?:\s+[A-Z][A-Za-z.'’-]+){1,3}$/.test(c));
    if (!name || /^(Nordonia|Knights|Varsity|Junior Varsity)$/i.test(name)) continue;
    const number = cells.find((c) => /^#?\d{1,2}$/.test(c))?.replace('#', '') || '';
    const position = cells.find((c) => /^(?:QB|RB|WR|TE|OL|DL|LB|DB|G|F|C|P|K|D|M|A|S|INF|OF|UTL)$/i.test(c)) || '';
    if (!out.some((x) => x.name === name)) out.push({ name, number, position });
  }
  return out;
}
function maxprepsRoster(rows) {
  return rows.filter((r) => r.length >= 2 && r.some((c) => /^\d{1,2}$/.test(c)) && r.some((c) => /[A-Za-z]{2,}/.test(c))).map((r) => ({
    number: r.find((c) => /^\d{1,2}$/.test(c)) || '',
    name: r.find((c) => /[A-Za-z]{2,}/.test(c)) || '',
    position: r.find((c) => /^(?:QB|RB|WR|TE|OL|DL|LB|DB|G|F|C|P|K|D|M|A|S|INF|OF|UTL)$/i.test(c)) || '',
  })).filter((p) => p.name);
}
function staffFromText(text) {
  const out = []; const seen = new Set();
  const lines = text.split(/\n+/).map(clean).filter(Boolean);
  for (let i = 0; i < lines.length; i++) {
    const role = /^(Head Coach|Assistant Coach|Coach|Head Varsity Coach|Athletic Director)$/i;
    if (role.test(lines[i]) && lines[i + 1] && !seen.has(lines[i + 1])) { seen.add(lines[i + 1]); out.push({ name: lines[i + 1], role: lines[i] }); }
    else if (role.test(lines[i + 1] || '') && lines[i] && !seen.has(lines[i])) { seen.add(lines[i]); out.push({ name: lines[i], role: lines[i + 1] }); }
  }
  return out;
}

let previous = { sports: [] };
try { previous = JSON.parse(await fs.readFile(new URL('./data.json', import.meta.url), 'utf8')); } catch { /* first run */ }
const previousByName = new Map((previous.sports || []).map((s) => [s.name, s]));
const seasonNotes = [];
const contributed = {};

/* ---- 1. find each team's pages on the two official Nordonia sites ---- */
const primaryMenu = await discover(PRIMARY);
const digitalMenu = await discover(DIGITAL);
const teamPages = await discoverTeamPages([PRIMARY, `${PRIMARY}teams`]);
const eventsCalendar = await readEventsCalendar();
const calendarCount = [...eventsCalendar.values()].reduce((n, l) => n + l.length, 0);
console.log(`Events calendar: ${calendarCount} entries for ${eventsCalendar.size} teams`);
if (!calendarCount) seasonNotes.push('events calendar: no entries recognised on ' + EVENTS_URL);
console.log(`Team pages found on primary site: ${teamPages.size}`);
console.log(`Menus: primary ${primaryMenu.length} schedule links, digital ${digitalMenu.length}`);
snapshot.menus = { primary: primaryMenu, digital: digitalMenu, teamPages: Object.fromEntries(teamPages) };

/* ---- 2. shared pages (read once) ---- */
const trackSite = await readPage(TRACK_SITE);
const trackParsed = parseTrackSite(trackSite.text, trackSite.links, SY, TRACK_SITE);
const athleticXc = parseMeetList((await readPage(ATHLETIC_XC)).text, SY, ATHLETIC_XC, 'Athletic.net');
const athleticTrackPage = await readPage(ATHLETIC_TRACK);
const athleticTrack = parseMeetList(athleticTrackPage.text, SY, ATHLETIC_TRACK, 'Athletic.net');
const athleticIndoor = parseMeetList((await readPage(ATHLETIC_INDOOR)).text, SY, ATHLETIC_INDOOR, 'Athletic.net');
snapshot.pages.trackSite = trackSite.text.slice(0, 4000);
snapshot.pages.athleticXc = athleticXc.length;

const joeEvents = [];
{
  let empty = 0;
  for (let wk = 1; wk <= 16 && empty < 5; wk++) {
    const url = `https://joeeitel.com/hsfoot/scoreboard/${SY.startYear}/week-${wk}`;
    const pg = await readPage(url);
    if (!/Scoreboard/i.test(pg.text || '')) { empty++; continue; }
    empty = 0;
    joeEvents.push(...parseJoeEitel(pg.text, SY, url, 'Football'));
  }
}

const meetExtras = async (sport) => {
  const tag = (list, name) => list.map((e) => ({ ...e, sourceName: name }));
  const ms = sport.milesplit ? { name: 'MileSplit', events: await readMileSplit(sport.milesplit) } : null;
  switch (sport.meet) {
    case 'xc': return [ms, { name: 'Athletic.net', events: athleticXc }];
    case 'track': return [{ name: 'Nordonia Track & Field site', events: tag(trackParsed.outdoor, 'Nordonia Track & Field site') }, ms, { name: 'Athletic.net', events: athleticTrack }];
    case 'indoor': return [{ name: 'Nordonia Track & Field site', events: tag(trackParsed.indoor, 'Nordonia Track & Field site') }, ms, { name: 'Athletic.net', events: athleticIndoor }];
    default: return [];
  }
};

/* ---- 3. each team ---- */
const sports = [];
for (const sport of SPORTS) {
  const { name } = sport;
  const old = previousByName.get(name) || {};
  const isMeet = Boolean(sport.meetOnly);
  const pLink = linkFor(primaryMenu, sport);
  const dLink = linkFor(digitalMenu, sport);

  // Official schedules: pages supplied directly first, then pattern-discovered team pages, then menu links.
  const official = [];
  const known = sport.urls || [];
  const patterned = sport.slugs.flatMap((sl) => (teamPages.get(sl) || []).slice(0, 3).map((x) => x.schedule));
  const queue = [...new Set([...known, ...patterned, pLink?.schedule, dLink?.schedule].filter(Boolean))];
  const tried = new Set();
  let scheduleUrl = queue[0] || PRIMARY;
  let reads = 0;
  while (queue.length && reads < 6) {
    const link = queue.shift();
    if (tried.has(link)) continue;
    tried.add(link); reads++;
    const pg = await readPage(link);
    const parsed = parseSchoolSite(pg.rows, pg.text, SY, link, name, Boolean(sport.meetOnly));
    snapshot.pages[`${slug(name)}|${link}`] = (pg.text || '').slice(0, 1800);
    if (parsed.events.length) { official.push(...parsed.events); if (!official.some((e) => e.sourceUrl === scheduleUrl)) scheduleUrl = link; }
    else {
      seasonNotes.push(`${name}: no schedule rows recognised on ${link}`);
      // A team landing page often links to its schedule page; follow it once.
      for (const l of pg.links) {
        if (/\/teams\/[^/]+\/[^/]+\/schedule\/?$/i.test(l.href) && !tried.has(l.href) && sport.slugs.some((sl) => l.href.includes(`/teams/${sl}/`))) queue.push(l.href);
      }
    }
  }

  // MaxPreps (schedule, roster, staff) — only used when the page confirms the current school year.
  let mpBase = ''; let mpParsed = { events: [], reason: 'not available' }; let mpRosterPage = { rows: [], text: '' }; let mpStaffPage = { rows: [], text: '' };
  for (const path of sport.mp) {
    const base = `${MAXPREPS}${path}/`;
    const pg = await readPage(`${base}schedule/`);
    const parsed = parseMaxPreps(pg.rows || [], pg.text || '', SY, `${base}schedule/`, name);
    if (!mpBase || !parsed.reason) { mpBase = base; mpParsed = parsed; }
    if (!parsed.reason) break;
  }
  if (mpBase && mpParsed.reason) seasonNotes.push(`${name}: MaxPreps skipped (${mpParsed.reason})`);
  if (mpBase && !mpParsed.reason) {
    const seasonOnly = (pg) => (pageMatchesSeason(pg.text, SY, name).ok ? pg : { text: '', rows: [] });
    mpRosterPage = seasonOnly(await readPage(`${mpBase}roster/`));
    mpStaffPage = seasonOnly(await readPage(`${mpBase}staff/`));
  }

  // Digital-site roster page.
  const rosterUrl = pLink?.roster || dLink?.roster || '';
  const siteRosterPage = rosterUrl ? await readPage(rosterUrl) : { rows: [], text: '' };

  official.push(...(eventsCalendar.get(name) || []));
  const dfEvents = official.map((e) => ({ ...e, sourceName: 'Nordonia Athletics' }));
  const lists = [
    { name: 'Nordonia Athletics', events: dfEvents },
    ...(await meetExtras(sport)).filter(Boolean),
    { name: 'MaxPreps', events: mpParsed.events },
    ...(name === 'Football' ? [{ name: 'JoeEitel.com', events: joeEvents }] : []),
  ];
  for (const l of lists) contributed[l.name] = (contributed[l.name] || 0) + l.events.filter((e) => inSchoolYear(e.isoDate, SY)).length;
  const merged = mergeEvents(lists);

  // Completed events from earlier refreshes are kept if every source later drops them (this school year only).
  const earlier = (old.events || []).map((o) => ({ ...o, isoDate: o.isoDate || toIso(o.dateLabel), sources: o.sources || ['Earlier refresh'] }));
  for (const o of earlier) {
    if (!inSchoolYear(o.isoDate, SY)) continue;
    if (!(o.result || /final|completed|forfeit/i.test(o.status || '')) && official.length) continue;
    if (merged.some((m) => m.isoDate === o.isoDate && sameOpponent(m.opponent, o.opponent))) continue;
    merged.push(o);
  }
  let finalEvents = finalizeEvents(merged, slug(name), SY);
  if (!finalEvents.length) finalEvents = finalizeEvents(earlier, slug(name), SY);
  if (isMeet) finalEvents = finalEvents.map((e) => ({ ...e, meet: true, home: false }));

  const mpRoster = maxprepsRoster(mpRosterPage.rows || []);
  const siteRoster = tableRoster(siteRosterPage.rows || []);
  const roster = siteRoster.length ? siteRoster : mpRoster;
  const staff = staffFromText(mpStaffPage.text || '').length ? staffFromText(mpStaffPage.text) : staffFromText(siteRosterPage.text || '');
  const finalRoster = roster.length ? roster : (old.roster || []);
  const finalStaff = staff.length ? staff : (old.staff || []);
  const srcNames = [...new Set(finalEvents.flatMap((e) => e.sources || []))].join(' + ');

  sports.push({
    name,
    events: finalEvents,
    roster: finalRoster,
    staff: finalStaff,
    seasonRecord: old.seasonRecord || null,
    links: {
      schedule: scheduleUrl,
      about: sport.urls?.[0] || pLink?.schedule || dLink?.schedule || PRIMARY,
      roster: rosterUrl || (mpBase ? `${mpBase}roster/` : (sport.urls?.[0] || PRIMARY)),
      staff: mpBase ? `${mpBase}staff/` : (rosterUrl || PRIMARY),
      maxpreps: mpBase,
      maxprepsSchedule: mpBase ? `${mpBase}schedule/` : '',
      digitalSchedule: dLink?.schedule || '',
    },
    sources: [{ name: 'Nordonia Athletics', url: scheduleUrl, priority: 1 }, ...(mpBase ? [{ name: 'MaxPreps', url: mpBase, priority: 2 }] : [])],
    dataStatus: {
      schedule: finalEvents.length ? `${finalEvents.length} ${SY.long} events from ${srcNames || 'earlier refresh'}` : `No ${SY.long} events published yet`,
      roster: roster.length ? `Retrieved from ${siteRoster.length ? 'Nordonia Athletics' : 'MaxPreps'}` : old.roster?.length ? 'Retained previous snapshot' : 'Not yet publicly retrieved',
      staff: staff.length ? 'Retrieved from public pages' : old.staff?.length ? 'Retained previous snapshot' : 'Not yet publicly retrieved',
    },
  });
}

/* ---- 4. sources, notices, output ---- */
const sources = [
  { name: 'Nordonia Knights Athletics — events calendar', url: EVENTS_URL, description: 'All-teams events calendar: a major source for upcoming events', type: 'primary' },
  { name: 'Nordonia Knights Athletics', url: PRIMARY, description: 'Primary official athletics site: schedules and program information', type: 'primary' },
  { name: 'Nordonia High School — digital sports site', url: DIGITAL, description: 'Official schedules, rosters, news and calendar (VantageSportz)', type: 'primary' },
  { name: 'Nordonia Track & Field site', url: TRACK_SITE, description: 'Meet-by-meet results for indoor and outdoor track', type: 'track' },
  { name: 'Athletic.net — Nordonia XC', url: ATHLETIC_XC, description: `Cross country ${SY.long} team page`, type: 'track' },
  { name: 'Athletic.net — Nordonia Track & Field', url: ATHLETIC_TRACK, description: `Track & field ${SY.startYear + 1} team page`, type: 'track' },
  { name: 'MileSplit — Nordonia', url: MILESPLIT, description: 'Cross country and track schedules and results', type: 'track' },
  { name: 'MaxPreps — Nordonia Knights', url: MAXPREPS, description: 'Supplemental schedules, results, rosters and staff', type: 'supplemental' },
  { name: 'JoeEitel.com — Ohio HS Football', url: 'https://www.joeeitel.com/hsfoot/', description: 'Football scores cross-check', type: 'supplemental' },
  { name: 'NFHS Network', url: 'https://www.nfhsnetwork.com/', description: 'Live streams and replays when available', type: 'streams' },
  { name: 'OHSAA', url: 'https://www.ohsaa.org/', description: 'Tournament information', type: 'reference' },
];
const countFor = { 'Nordonia Knights Athletics — events calendar': '__calendar', 'MileSplit — Nordonia': 'MileSplit', 'Nordonia Knights Athletics': 'Nordonia Athletics', 'Nordonia Track & Field site': 'Nordonia Track & Field site', 'MaxPreps — Nordonia Knights': 'MaxPreps', 'JoeEitel.com — Ohio HS Football': 'JoeEitel.com' };
contributed.__calendar = calendarCount;
for (const src of sources) { const k = countFor[src.name]; if (k) src.description += ` · ${contributed[k] || 0} ${SY.long} events this refresh`; }

const notices = [];
for (const s of sports) {
  for (const e of s.events) {
    const before = (previous.sports || []).find((x) => x.name === s.name)?.events?.find((x) => x.id === e.id);
    if (before && before.status !== e.status) notices.push({ type: 'status-change', sport: s.name, eventId: e.id, message: `${s.name}: ${e.opponent || 'event'} status changed from ${before.status} to ${e.status}`, date: e.dateLabel });
  }
}
const health = {
  pagesFailed: failures.length,
  failures: failures.slice(0, 15),
  eventsCalendarEntries: calendarCount,
  menuLinksFound: { primary: primaryMenu.length, digital: digitalMenu.length, primaryTeamPages: teamPages.size },
  sportsWithSchedule: sports.filter((x) => x.events.length).length,
  sportsWithRoster: sports.filter((x) => x.roster.length).length,
  sportsWithStaff: sports.filter((x) => x.staff.length).length,
  totalSports: sports.length,
};
const out = {
  updatedAt: new Date().toISOString(),
  schoolYear: SY.long,
  seasonNotes,
  health,
  source: 'Nordonia Knights Athletics + digital sports site (primary); Nordonia Track & Field site, Athletic.net, MaxPreps, JoeEitel.com (cross-checked)',
  sports,
  sources,
  notices,
  logoPolicy: { primary: 'nordonia-logo.png', description: 'Only the supplied Nordonia Knights logo is used. No generated or substituted school marks.' },
  refreshNotes: 'The scheduled job reads public Nordonia athletics pages. Rosters, staff, results and streams are only shown when a source exposes them. Missing data stays explicitly missing.',
};
await fs.writeFile(new URL('./data.json', import.meta.url), JSON.stringify(out, null, 2));
await fs.writeFile(new URL('./source-snapshot.json', import.meta.url), JSON.stringify({ updatedAt: out.updatedAt, ...snapshot }, null, 2));
await browser.close();
console.log(`Refreshed ${sports.length} teams; ${sports.reduce((n, s) => n + s.events.length, 0)} event records; ${notices.length} status changes; ${failures.length} page failures.`);
