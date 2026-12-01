import { ExternalLink } from 'lucide-react';
import { DIGITAL_SITE, OFFICIAL_SCHEDULE, RESULT_SOURCES } from './constants';
import { mapsUrl, safeUrl } from './helpers';

function Panel({ title, children, linkHref, linkLabel }) {
  return (
    <div className="panel">
      <h3>{title}</h3>
      {children}
      <a href={linkHref} target="_blank" rel="noreferrer">{linkLabel} <ExternalLink size={13} /></a>
    </div>
  );
}

export function RosterPanels({ sports }) {
  return (
    <div className="teamGrid">
      {sports.map((s) => (
        <Panel
          key={s.name}
          title={s.name}
          linkHref={s.links?.roster || s.links?.about || DIGITAL_SITE}
          linkLabel="Check official roster"
        >
          {s.roster?.length ? (
            <ul>
              {s.roster.map((p, i) => (
                <li key={i}>
                  {typeof p === 'string' ? p : (
                    <>{p.name}{p.number ? ` · #${p.number}` : ''}{p.position ? ` · ${p.position}` : ''}</>
                  )}
                </li>
              ))}
            </ul>
          ) : (
            <p className="muted">Roster not yet available in the verified public data feed.</p>
          )}
        </Panel>
      ))}
    </div>
  );
}

export function StaffPanels({ sports }) {
  return (
    <div className="teamGrid">
      {sports.map((s) => (
        <Panel
          key={s.name}
          title={s.name}
          linkHref={s.links?.staff || s.links?.roster || s.links?.about || DIGITAL_SITE}
          linkLabel="Check official staff page"
        >
          {s.staff?.length ? (
            <ul>
              {s.staff.map((p, i) => (
                <li key={i}>{typeof p === 'string' ? p : `${p.name}${p.role ? ' — ' + p.role : ''}`}</li>
              ))}
            </ul>
          ) : (
            <p className="muted">Coaching staff not yet available in the verified public data feed.</p>
          )}
        </Panel>
      ))}
    </div>
  );
}

export function VenuePanels({ sports }) {
  return (
    <div className="teamGrid">
      {sports.map((s) => (
        <Panel
          key={s.name}
          title={s.name}
          linkHref={s.links?.schedule || OFFICIAL_SCHEDULE}
          linkLabel="Open event listings"
        >
          {(s.events || []).map((e, i) => {
            const directions = mapsUrl(e);
            const stream = safeUrl(e.streamUrl);
            return (
              <div className="venue" key={e.id || i}>
                <b>{e.venue || 'Venue not listed'}</b>
                <span>{e.dateLabel} · {e.opponent || ''}</span>
                {directions && <a href={directions} target="_blank" rel="noreferrer">Directions ↗</a>}
                {stream && <a href={stream} target="_blank" rel="noreferrer">Live stream / replay ↗</a>}
              </div>
            );
          })}
          {!s.events?.length && (
            <p className="muted">
              Venue and streaming links will appear here when a source publishes verified event details.
            </p>
          )}
        </Panel>
      ))}
    </div>
  );
}

/** Row of links for double-checking a sport's results on the recommended sites. */
export function ResultSources({ sport }) {
  const links = [
    { name: 'Nordonia Athletics (official)', url: sport.links?.schedule || OFFICIAL_SCHEDULE },
    sport.links?.maxprepsSchedule && { name: 'MaxPreps', url: sport.links.maxprepsSchedule },
    ...(RESULT_SOURCES[sport.name] || []),
  ].filter(Boolean);
  return (
    <div className="resultSources">
      <span>Check results on</span>
      {links.map((l) => (
        <a key={l.name} href={l.url} target="_blank" rel="noreferrer">{l.name} <ExternalLink size={12} /></a>
      ))}
    </div>
  );
}
