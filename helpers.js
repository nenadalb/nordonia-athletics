const FINISHED = /final|completed|forfeit/i;

/** Returns a normalized http(s) URL, or '' if the value is missing/unsafe. */
export function safeUrl(value) {
  try {
    const url = new URL(value);
    return ['https:', 'http:'].includes(url.protocol) ? url.href : '';
  } catch {
    return '';
  }
}

/** Google Maps directions link for an event, or '' if there is no usable venue. */
export function mapsUrl(event) {
  const custom = safeUrl(event.directionsUrl);
  if (custom) return custom;

  let query = '';
  if (event.venue) {
    query = [event.venue, event.city, event.state || 'Ohio'].filter(Boolean).join(', ');
  } else if (event.home && !event.meet) {
    query = 'Nordonia High School, 8006 S Bedford Rd, Macedonia, OH 44056';
  } else if (!event.home && !event.meet && event.opponent) {
    query = `${event.opponent} High School, Ohio`; // best-effort search when the source lists no venue
  }
  return query
    ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`
    : '';
}

export function isFinished(event) {
  return Boolean(event.result) || FINISHED.test(event.status || '');
}

/** "W-L-T" from the W / L / T letter of each result; null if no results yet. */
export function recordFromEvents(events) {
  let w = 0, l = 0, t = 0;
  for (const e of events) {
    const m = (e.result || '').match(/^\s*([WLT])\b/i);
    if (!m) continue;
    const letter = m[1].toUpperCase();
    if (letter === 'W') w++;
    else if (letter === 'L') l++;
    else t++;
  }
  return w + l + t ? `${w}-${l}-${t}` : null;
}

export function statusClass(status = '') {
  if (/cancel|postpon/i.test(status)) return 'cancelled';
  if (/final|completed/i.test(status)) return 'final';
  return '';
}

const MONTHS = ['JAN','FEB','MAR','APR','MAY','JUN','JUL','AUG','SEP','OCT','NOV','DEC'];
const WEEKDAYS = ['SUN','MON','TUE','WED','THU','FRI','SAT'];

/** Best-effort Date from labels like "Fri Aug 21, 2026" or "FRI 8/21/2026". Returns null if unknown. */
export function parseEventDate(label = '') {
  const text = String(label);
  let m = text.match(/(\d{1,2})\/(\d{1,2})\/(\d{2,4})/);
  if (m) {
    const year = Number(m[3].length === 2 ? `20${m[3]}` : m[3]);
    return new Date(year, Number(m[1]) - 1, Number(m[2]), 12);
  }
  const t = Date.parse(text);
  if (!Number.isNaN(t)) {
    const d = new Date(t);
    return new Date(d.getFullYear(), d.getMonth(), d.getDate(), 12);
  }
  return null;
}

export function dateParts(label) {
  const d = parseEventDate(label);
  if (!d) return null;
  return {
    date: d,
    month: MONTHS[d.getMonth()],
    day: d.getDate(),
    weekday: WEEKDAYS[d.getDay()],
    monthLabel: d.toLocaleDateString('en-US', { month: 'long', year: 'numeric' }),
  };
}

/** "W", "L" or "T" from a result string such as "W 36-34". */
export function outcome(result = '') {
  const m = String(result).match(/^\s*([WLT])\b/i);
  return m ? m[1].toUpperCase() : '';
}

export function sortByDate(events, direction = 1) {
  return [...events].sort((a, b) => {
    const da = parseEventDate(a.dateLabel)?.getTime() ?? Number.MAX_SAFE_INTEGER;
    const db = parseEventDate(b.dateLabel)?.getTime() ?? Number.MAX_SAFE_INTEGER;
    return (da - db) * direction;
  });
}

export function timeAgo(iso) {
  if (!iso) return null;
  const mins = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (Number.isNaN(mins)) return null;
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins} min ago`;
  const hrs = Math.round(mins / 60);
  if (hrs < 24) return `${hrs} hr ago`;
  const days = Math.round(hrs / 24);
  return `${days} day${days === 1 ? '' : 's'} ago`;
}

/** True when the data feed has not refreshed in over 12 hours. */
export function isStale(iso) {
  if (!iso) return true;
  return Date.now() - new Date(iso).getTime() > 12 * 60 * 60 * 1000;
}

export function startOfToday() {
  const d = new Date();
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

/** True when the event date is known and before today. */
export function isPast(event) {
  const d = parseEventDate(event.dateLabel);
  return Boolean(d) && d < startOfToday();
}

export function isCancelled(event) {
  return /cancel|postpon/i.test(event.status || '');
}

/** School year runs Aug 1 - Jul 31. */
export function schoolYearBounds(now = new Date()) {
  const y = now.getMonth() >= 7 ? now.getFullYear() : now.getFullYear() - 1;
  return {
    start: new Date(y, 7, 1),
    end: new Date(y + 1, 6, 31, 23, 59, 59),
    label: `${y}-${String((y + 1) % 100).padStart(2, '0')}`,
  };
}

/** True when the event date falls inside the current school year. */
export function inSchoolYear(event) {
  const d = parseEventDate(event.dateLabel);
  if (!d) return false;
  const { start, end } = schoolYearBounds();
  return d >= start && d <= end;
}
