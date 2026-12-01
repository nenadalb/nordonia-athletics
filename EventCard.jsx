import { Clock3, ExternalLink, MapPin, Radio } from 'lucide-react';
import { dateParts, isCancelled, isPast, mapsUrl, outcome, safeUrl, statusClass } from './helpers';

export default function EventCard({ event, showSport = true }) {
  const parts = dateParts(event.dateLabel);
  const directions = mapsUrl(event);
  const stream = safeUrl(event.streamUrl);
  const source = safeUrl(event.sourceUrl);
  const logo = safeUrl(event.opponentLogo?.src);
  const result = outcome(event.result);

  return (
    <article className="event">
      <div className="dateBlock" aria-label={event.dateLabel || 'Date to be announced'}>
        {parts ? (
          <>
            <span className="mon">{parts.month}</span>
            <b className="day">{parts.day}</b>
            <span className="dow">{parts.weekday}</span>
          </>
        ) : (
          <span className="tba">{event.dateLabel || 'TBA'}</span>
        )}
      </div>

      <div className="eventBody">
        <div className="chips">
          {showSport && <span className="chip">{event.sport}</span>}
          {event.level && <span className="chip ghost">{event.level}</span>}
          {event.meet ? <span className="chip ghost">Meet</span> : <span className="chip ghost">{event.home ? 'Home' : 'Away'}</span>}
          {event.sources?.length > 1 && (
            <span className="chip verified" title={`Confirmed by: ${event.sources.join(', ')}`}>
              ✓ {event.sources.length} sources
            </span>
          )}
          {event.resultConflict && (
            <span className="chip warnchip" title="Sources report different scores; the official source is shown.">
              Scores differ by source
            </span>
          )}
        </div>
        <h3>
          {!event.meet && <span className="vs">{event.home ? 'vs' : 'at'}</span>} {event.opponent || 'Opponent TBA'}
        </h3>
        <p className="where">
          <span><Clock3 size={14} />{event.time || 'Time TBA'}</span>
          <span><MapPin size={14} />{event.venue || 'Venue not listed'}</span>
        </p>
      </div>

      {logo && (
        <img
          className="opponentLogo"
          src={logo}
          alt={event.opponentLogo.alt || `${event.opponent} logo`}
          loading="lazy"
        />
      )}

      <div className="eventSide">
        {event.result ? (
          <div className={`scoreBox ${result.toLowerCase()}`}>
            <b>{result || '•'}</b>
            <span>{event.result.replace(/^\s*[WLT]\s*/i, '')}</span>
          </div>
        ) : (
          <span className={`status ${statusClass(event.status)}`}>
            {isPast(event) && !isCancelled(event) ? 'Score not posted' : event.status || 'Scheduled'}
          </span>
        )}
        <div className="eventActions">
          {stream && (
            <a href={stream} target="_blank" rel="noreferrer"><Radio size={14} /> Watch</a>
          )}
          {directions && (
            <a href={directions} target="_blank" rel="noreferrer"><MapPin size={14} /> Directions</a>
          )}
          {source && (
            <a href={source} target="_blank" rel="noreferrer" aria-label="Event source"><ExternalLink size={13} /></a>
          )}
        </div>
      </div>
    </article>
  );
}
