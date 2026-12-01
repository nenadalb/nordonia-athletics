import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle, Bell, BellRing, CalendarDays, ClipboardList, ExternalLink, Info,
  Radio, RefreshCw, Search, ShieldCheck, Trophy, Users, X,
} from 'lucide-react';
import EventCard from './EventCard';
import Hero from './Hero';
import { InstallBar, InstallHeaderButton, InstallHelp, useInstall } from './InstallButton';
import { ResultSources, RosterPanels, StaffPanels, VenuePanels } from './TeamPanels';
import {
  DATA_URL, FALLBACK_DATA, LOGO_URL, MEET_BASED, OFFICIAL_SCHEDULE, REFRESH_INTERVAL_MS, RESULT_SOURCES, SCHOOL,
} from './constants';
import {
  dateParts, inSchoolYear, isFinished, isPast, isStale, parseEventDate, recordFromEvents,
  safeUrl, schoolYearBounds, sortByDate, startOfToday, timeAgo,
} from './helpers';
import { checkForChanges, notificationsEnabled, setNotificationsEnabled } from './notifications';

const TABS = [
  ['Schedule', CalendarDays],
  ['Results', Trophy],
  ['Rosters', Users],
  ['Staff', ClipboardList],
  ['Venues & Streams', Radio],
];

function Anchor({ href, children, ...props }) {
  return <a href={href} target="_blank" rel="noreferrer" {...props}>{children}</a>;
}

function groupByMonth(events) {
  const groups = [];
  for (const e of events) {
    const label = dateParts(e.dateLabel)?.monthLabel || 'Date to be announced';
    const last = groups[groups.length - 1];
    if (last && last.label === label) last.items.push(e);
    else groups.push({ label, items: [e] });
  }
  return groups;
}

export default function App() {
  const [data, setData] = useState(FALLBACK_DATA);
  const [loaded, setLoaded] = useState(false);
  const [active, setActive] = useState('All Sports');
  const [tab, setTab] = useState('Schedule');
  const [query, setQuery] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [alertsOn, setAlertsOn] = useState(notificationsEnabled);
  const [, setTick] = useState(0);
  const [online, setOnline] = useState(() => navigator.onLine);
  const install = useInstall();

  const load = useCallback(async (force = false) => {
    setBusy(true);
    setError('');
    try {
      const res = await fetch(`${DATA_URL}${force ? `?t=${Date.now()}` : ''}`, { cache: 'no-store' });
      if (!res.ok) throw new Error('Data feed unavailable');
      const next = await res.json();
      setData(next);
      setLoaded(true);
      if (alertsOn) checkForChanges(next);
    } catch {
      setError('The latest data feed could not be loaded. Showing the last available directory; check the official Knights Athletics site for current event details.');
    } finally {
      setBusy(false);
    }
  }, [alertsOn]);

  useEffect(() => {
    load();
    const refresh = setInterval(load, REFRESH_INTERVAL_MS);
    const clock = setInterval(() => setTick((n) => n + 1), 60 * 1000); // keeps "x min ago" current
    const onFocus = () => load();
    const goOnline = () => { setOnline(true); load(true); };
    const goOffline = () => setOnline(false);
    window.addEventListener('focus', onFocus);
    window.addEventListener('online', goOnline);
    window.addEventListener('offline', goOffline);
    return () => {
      clearInterval(refresh);
      clearInterval(clock);
      window.removeEventListener('focus', onFocus);
      window.removeEventListener('online', goOnline);
      window.removeEventListener('offline', goOffline);
    };
  }, [load]);

  async function toggleAlerts() {
    if (alertsOn) {
      setNotificationsEnabled(false);
      setAlertsOn(false);
      setNotice('Alerts turned off on this device.');
      return;
    }
    if (!('Notification' in window)) {
      setNotice('Browser notifications are not supported on this device.');
      return;
    }
    const permission = await Notification.requestPermission();
    if (permission !== 'granted') {
      setNotice('Notifications were not enabled. You can change this in your browser settings.');
      return;
    }
    setNotificationsEnabled(true);
    setAlertsOn(true);
    checkForChanges(data);
    setNotice('Schedule-change alerts are on. They are delivered while this site is open in your browser.');
  }

  const season = schoolYearBounds().label;
  // Only the current school year is ever shown, even if older records slip into the data file.
  const allSports = useMemo(
    () => (data.sports || FALLBACK_DATA.sports).map((s) => ({ ...s, events: (s.events || []).filter(inSchoolYear) })),
    [data],
  );
  const chosen = useMemo(
    () => (active === 'All Sports' ? allSports : allSports.filter((s) => s.name === active)),
    [active, allSports],
  );
  const currentSport = active === 'All Sports' ? null : chosen[0];

  const everyEvent = useMemo(
    () => allSports.flatMap((s) => (s.events || []).map((e) => ({ ...e, sport: s.name }))),
    [allSports],
  );

  const next = useMemo(() => {
    const today = startOfToday();
    return sortByDate(everyEvent).find((e) => {
      const d = parseEventDate(e.dateLabel);
      return d && d >= today && !isFinished(e) && !/cancel/i.test(e.status || '');
    });
  }, [everyEvent]);

  const stats = useMemo(() => {
    const today = startOfToday();
    const upcoming = everyEvent.filter((e) => {
      const d = parseEventDate(e.dateLabel);
      return d && d >= today && !isFinished(e);
    }).length;
    return {
      sports: allSports.length,
      upcoming,
      record: recordFromEvents(everyEvent),
      updated: timeAgo(data.updatedAt) || 'Pending',
    };
  }, [everyEvent, allSports, data.updatedAt]);

  const visibleEvents = useMemo(() => {
    const q = query.trim().toLowerCase();
    const events = chosen
      .flatMap((s) => (s.events || []).map((e) => ({ ...e, sport: s.name })))
      .filter((e) => !q || `${e.sport} ${e.opponent || ''} ${e.venue || ''} ${e.status || ''}`.toLowerCase().includes(q));
    if (tab === 'Results') {
      return sortByDate(events.filter((e) => isFinished(e) || isPast(e)), -1);
    }
    return sortByDate(events.filter((e) => !isFinished(e) && !isPast(e)));
  }, [chosen, query, tab]);

  const changes = (data.notices || []).filter((n) => n.type === 'status-change').slice(0, 3);
  const officialLink = currentSport?.links?.schedule || OFFICIAL_SCHEDULE;
  const stale = loaded && isStale(data.updatedAt);

  function chooseSport(name) {
    setActive(name);
    setTab('Schedule');
    setQuery('');
    document.getElementById('teams')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function renderTab() {
    if (tab === 'Schedule' || tab === 'Results') {
      if (!visibleEvents.length) {
        return (
          <div className="empty">
            <CalendarDays size={32} />
            <h3>No {tab === 'Results' ? 'results' : 'upcoming events'} in the data feed yet</h3>
            <p>
              {currentSport && MEET_BASED.has(currentSport.name)
                ? `${currentSport.name} meets and tournaments are scored as placings and times, not game scores, so ${tab === 'Results' ? 'results' : 'schedules'} live on the team pages below.`
                : 'New information appears here automatically as soon as it is published. Missing records are never invented.'}
            </p>
            {currentSport && MEET_BASED.has(currentSport.name) ? (
              <div className="meetButtons">
                {(RESULT_SOURCES[currentSport.name] || []).map((l) => (
                  <Anchor key={l.name} className="btn solid small" href={l.url}>{l.name} <ExternalLink size={14} /></Anchor>
                ))}
              </div>
            ) : (
              <Anchor className="btn solid small" href={officialLink}>Check official site <ExternalLink size={14} /></Anchor>
            )}
          </div>
        );
      }
      return groupByMonth(visibleEvents).map((group) => (
        <div key={group.label} className="monthGroup">
          <h4>{group.label}</h4>
          {group.items.map((e, i) => (
            <EventCard key={e.id || i} event={e} showSport={active === 'All Sports'} />
          ))}
        </div>
      ));
    }
    if (tab === 'Rosters') return <RosterPanels sports={chosen} />;
    if (tab === 'Staff') return <StaffPanels sports={chosen} />;
    return <VenuePanels sports={chosen} />;
  }

  return (
    <div className="app">
      <header className="topbar">
        <div className="topbarInner">
          <a className="brand" href="#top" aria-label="Nordonia Knights Athletics home">
            <img src={LOGO_URL} alt="" />
            <div><b>NORDONIA KNIGHTS</b><span>ATHLETICS</span></div>
          </a>
          <div className="topActions">
            <span className={`fresh ${stale ? 'stale' : ''}`} title={data.updatedAt ? new Date(data.updatedAt).toLocaleString() : ''}>
              <i />{data.updatedAt ? `Updated ${timeAgo(data.updatedAt)}` : 'Awaiting first update'}
            </span>
            <InstallHeaderButton install={install} />
            <button className={`iconBtn ${alertsOn ? 'on' : ''}`} onClick={toggleAlerts} aria-pressed={alertsOn}>
              {alertsOn ? <BellRing size={16} /> : <Bell size={16} />}
              <span>{alertsOn ? 'Alerts on' : 'Get alerts'}</span>
            </button>
            <button className="iconBtn primary" onClick={() => load(true)} disabled={busy}>
              <RefreshCw size={16} className={busy ? 'spin' : ''} />
              <span>{busy ? 'Updating' : 'Refresh'}</span>
            </button>
          </div>
        </div>
      </header>

      <InstallBar install={install} />
      <InstallHelp install={install} />
      <div id="top" />
      <Hero next={next} stats={stats} season={season} onOpenSport={chooseSport} />

      <main className="container">
        {changes.length > 0 && (
          <div className="banner warn">
            <AlertCircle size={18} />
            <div>
              <b>Recent schedule changes</b>
              {changes.map((c) => <span key={c.eventId}>{c.message}</span>)}
            </div>
          </div>
        )}
        {!online && (
          <div className="banner warn">
            <AlertCircle size={18} />
            <div>You're offline. Showing the last saved schedule{data.updatedAt ? ` (updated ${timeAgo(data.updatedAt)})` : ''}. Scores and cancellations refresh when you're back online.</div>
          </div>
        )}
        {notice && (
          <div className="banner info">
            <Info size={18} /><div>{notice}</div>
            <button onClick={() => setNotice('')} aria-label="Dismiss"><X size={16} /></button>
          </div>
        )}
        {error && (
          <div className="banner warn">
            <AlertCircle size={18} />
            <div>{error} <Anchor href={OFFICIAL_SCHEDULE}>Open official site ↗</Anchor></div>
          </div>
        )}
        {stale && !error && (
          <div className="banner warn">
            <AlertCircle size={18} />
            <div>Data has not refreshed in over 12 hours. Confirm times and cancellations on the <Anchor href={OFFICIAL_SCHEDULE}>official Knights Athletics site ↗</Anchor>.</div>
          </div>
        )}

        <section id="teams" className="teams">
          <div className="sectionHead">
            <div>
              <div className="eyebrow">KNIGHTS SPORTS · {season} SEASON</div>
              <h2>{active === 'All Sports' ? `All ${allSports.length} Teams` : active}</h2>
            </div>
            <label className="search">
              <Search size={17} />
              <input
                placeholder="Search opponents, venues, sports…"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                aria-label="Search events"
              />
            </label>
          </div>

          <div className="sportChips" role="tablist" aria-label="Sports">
            {['All Sports', ...allSports.map((s) => s.name)].map((name) => (
              <button key={name} className={active === name ? 'active' : ''} onClick={() => chooseSport(name)}>{name}</button>
            ))}
          </div>

          <div className="layout">
            <aside className="sports" aria-label="Sports">
              {['All Sports', ...allSports.map((s) => s.name)].map((name) => {
                const count = name === 'All Sports'
                  ? allSports.length
                  : (allSports.find((s) => s.name === name)?.events || []).length;
                return (
                  <button key={name} className={active === name ? 'active' : ''} onClick={() => chooseSport(name)}>
                    <span>{name}</span><em>{count}</em>
                  </button>
                );
              })}
            </aside>

            <section className="content">
              {currentSport && (
                <>
                <div className="sportIntro">
                  <div>
                    <div className="eyebrow">TEAM CENTER</div>
                    <h2>{currentSport.name}</h2>
                    <p>Season record <b>{currentSport.seasonRecord || recordFromEvents(currentSport.events || []) || 'not published'}</b></p>
                  </div>
                  <Anchor className="btn outline dark small" href={officialLink}>Official team page <ExternalLink size={14} /></Anchor>
                </div>
                <ResultSources sport={currentSport} />
                </>
              )}

              <div className="tabs" role="tablist">
                {TABS.map(([name, Icon]) => (
                  <button key={name} role="tab" aria-selected={tab === name} className={tab === name ? 'selected' : ''} onClick={() => setTab(name)}>
                    <Icon size={15} />{name}
                  </button>
                ))}
              </div>

              <div className="tabBody">{renderTab()}</div>
            </section>
          </div>
        </section>

        <section className="sourcePanel">
          <div>
            <div className="eyebrow">TRUSTED INFORMATION</div>
            <h2>Sources &amp; updates</h2>
            <p>Only {season} school-year events are shown. Data is collected automatically every hour from several public athletics sites. The Nordonia Knights Athletics site, including its all-teams events calendar, is the primary source; the Nordonia digital sports site, MaxPreps, Athletic.net, MileSplit and the Nordonia Track &amp; Field site are cross-checked against it, and a game confirmed by more than one source is marked. Nothing is invented — missing information is labeled as missing.</p>
            <div className="policy">
              <ShieldCheck size={18} />
              <span>Only the Nordonia Knights logo is used for Nordonia. Opponent logos appear only when an official event source supplies the image.</span>
            </div>
          </div>
          <div className="sourceCards">
            {(data.sources || []).filter((s) => safeUrl(s.url)).map((s) => (
              <Anchor key={s.url} href={safeUrl(s.url)}>
                <b>{s.name}</b><span>{s.description || 'Supplemental public source'}</span>
                <ExternalLink size={14} />
              </Anchor>
            ))}
          </div>
        </section>

        <details className="coverage">
          <summary>Data coverage by sport</summary>
          <div className="coverageGrid">
            {allSports.map((s) => (
              <div key={s.name}>
                <b>{s.name}</b>
                <span>{s.dataStatus?.schedule || ((s.events || []).length ? 'Events available' : 'No schedule records')}</span>
                <span>{(s.roster || []).length} roster · {(s.staff || []).length} staff</span>
              </div>
            ))}
          </div>
        </details>
      </main>

      <footer>
        <div className="footerInner">
          <div className="footBrand"><img src={LOGO_URL} alt="" /><b>Nordonia Knights Athletics</b></div>
          <p>Independent community app — not an official Nordonia Hills City Schools site. {SCHOOL.name}, {SCHOOL.address} · {SCHOOL.phone}. Always confirm times, locations and cancellations with the school.</p>
          <span>© {new Date().getFullYear()} Nordonia Knights Athletics Fan App</span>
        </div>
      </footer>
    </div>
  );
}
