import logo from './nordonia-logo.png';
import { MAXPREPS, MEET_BASED, SPORTS, SPORT_NAMES } from './sports.mjs';

export { MEET_BASED, SPORTS, SPORT_NAMES };

export const SCHOOL = {
  name: 'Nordonia High School',
  address: '8006 S Bedford Rd, Macedonia, OH 44056',
  phone: '330-468-4687',
};

// Official sources, in priority order.
export const PRIMARY_SITE = 'https://nordoniaknightsathletics.org/';
export const DIGITAL_SITE = 'https://52306.digitalsports.com/';
export const OFFICIAL_SCHEDULE = PRIMARY_SITE;
export const ASSET_BASE = import.meta.env.BASE_URL;
export const DATA_URL = `${ASSET_BASE}data/data.json`;
export const LOGO_URL = logo;

export const REFRESH_INTERVAL_MS = 15 * 60 * 1000;

// Used until data.json loads (or if it fails to load).
export const FALLBACK_DATA = {
  updatedAt: null,
  sports: SPORTS.map(({ name }) => ({
    name,
    events: [],
    roster: [],
    staff: [],
    links: { schedule: PRIMARY_SITE },
    dataStatus: {
      schedule: 'Awaiting first successful refresh',
      roster: 'Not yet retrieved',
      staff: 'Not yet retrieved',
    },
  })),
  sources: [],
};

/* Where to double-check results for each sport. */
const now = new Date();
const SEASON_START = now.getMonth() >= 7 ? now.getFullYear() : now.getFullYear() - 1; // school year starts in August

const OHSAA = { name: 'OHSAA', url: 'https://www.ohsaa.org/' };
const BAUM = { name: "Baum's Page", url: 'https://www.baumspage.com/' };
const MILESPLIT = { name: 'MileSplit — Nordonia', url: 'https://oh.milesplit.com/teams/10158-nordonia' };
const ATHLETICNET_XC = { name: 'Athletic.net — Nordonia XC', url: `https://www.athletic.net/team/7875/cross-country/${SEASON_START}` };
const ATHLETICNET_TRACK = { name: 'Athletic.net — Nordonia Track', url: `https://www.athletic.net/team/7875/track-and-field-outdoor/${SEASON_START + 1}` };
const TRACK_SITE = { name: 'Nordonia Track & Field site', url: 'https://sites.google.com/a/nordoniaschools.org/nordonia-track-and-field/home' };
const JOE = { name: 'JoeEitel.com', url: 'https://www.joeeitel.com/hsfoot/' };
const IWANAMAKER = { name: 'iWanamaker', url: 'https://www.iwanamaker.com/' };

export const RESULT_SOURCES = {
  Football: [JOE],
  'Boys Cross Country': [MILESPLIT, ATHLETICNET_XC],
  'Girls Cross Country': [MILESPLIT, ATHLETICNET_XC],
  'Boys Track and Field': [ATHLETICNET_TRACK, MILESPLIT, TRACK_SITE],
  'Girls Track and Field': [ATHLETICNET_TRACK, MILESPLIT, TRACK_SITE],
  'Indoor Track': [MILESPLIT, TRACK_SITE],
  'Boys Wrestling': [{ name: 'Trackwrestling', url: 'https://www.trackwrestling.com/' }, BAUM],
  'Girls Wrestling': [{ name: 'Trackwrestling', url: 'https://www.trackwrestling.com/' }, BAUM],
  'Boys Swimming': [{ name: 'SwimCloud', url: 'https://www.swimcloud.com/' }, BAUM],
  'Girls Swimming': [{ name: 'SwimCloud', url: 'https://www.swimcloud.com/' }, BAUM],
  'Boys Golf': [BAUM, IWANAMAKER],
  'Girls Golf': [BAUM, IWANAMAKER],
  'Boys Bowling': [OHSAA],
  'Girls Bowling': [OHSAA],
  'Ice Hockey': [OHSAA],
};

/** MaxPreps team page for a sport (null for sports MaxPreps does not carry). */
export function maxprepsFor(name) {
  const path = SPORTS.find((s) => s.name === name)?.mp?.[0];
  return path ? `${MAXPREPS}${path}/schedule/` : null;
}
