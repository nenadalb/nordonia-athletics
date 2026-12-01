import { CalendarDays, ExternalLink, Clock3, MapPin, Trophy, Users } from 'lucide-react';
import { DIGITAL_SITE, LOGO_URL, PRIMARY_SITE } from './constants';
import { dateParts, mapsUrl } from './helpers';

function Stat({ icon: Icon, value, label }) {
  return (
    <div className="stat">
      <Icon size={18} />
      <div><b>{value}</b><span>{label}</span></div>
    </div>
  );
}

export default function Hero({ next, stats, season, onOpenSport }) {
  const parts = next ? dateParts(next.dateLabel) : null;
  const directions = next ? mapsUrl(next) : '';

  return (
    <section className="hero">
      <div className="heroInner">
        <div className="heroCopy">
          <div className="eyebrow light">NORDONIA HILLS CITY SCHOOLS · {season} SEASON</div>
          <h1>Every team.<br /><em>Every game.</em></h1>
          <p>Schedules, scores, rosters and coaches for every Nordonia High School team, refreshed automatically throughout the day.</p>
          <div className="heroLinks">
            <a className="btn solid" href={PRIMARY_SITE} target="_blank" rel="noreferrer">
              Official Knights Athletics site <ExternalLink size={14} />
            </a>
            <a className="btn outline" href={DIGITAL_SITE} target="_blank" rel="noreferrer">
              Team schedules &amp; rosters <ExternalLink size={14} />
            </a>
          </div>
        </div>

        <div className="heroCard">
          <img className="heroLogo" src={LOGO_URL} alt="" aria-hidden="true" />
          <div className="eyebrow light">NEXT UP</div>
          {next ? (
            <>
              <h3>{next.meet ? '' : `${next.home ? 'vs' : 'at'} `}{next.opponent || 'Opponent TBA'}</h3>
              <p className="nextSport">{next.sport}</p>
              <div className="nextMeta">
                <span><CalendarDays size={15} />{parts ? `${parts.weekday} ${parts.month} ${parts.day}` : next.dateLabel || 'Date TBA'}</span>
                <span><Clock3 size={15} />{next.time || 'Time TBA'}</span>
                <span><MapPin size={15} />{next.venue || 'Venue not listed'}</span>
              </div>
              <div className="nextActions">
                <button className="btn solid small" onClick={() => onOpenSport(next.sport)}>View team</button>
                {directions && (
                  <a className="btn outline small" href={directions} target="_blank" rel="noreferrer">Directions</a>
                )}
              </div>
            </>
          ) : (
            <p className="nextEmpty">No upcoming events are published yet. New games appear here automatically.</p>
          )}
        </div>
      </div>

      <div className="statStrip">
        <Stat icon={Users} value={stats.sports} label="Teams" />
        <Stat icon={CalendarDays} value={stats.upcoming} label="Upcoming events" />
        <Stat icon={Trophy} value={stats.record || '—'} label="Overall record (W-L-T)" />
        <Stat icon={Clock3} value={stats.updated} label="Last data refresh" />
      </div>
    </section>
  );
}
