// Shared list of Nordonia teams. Used by the app (constants.js) and the data refresh (refresh-data.mjs).
// Teams follow the sport menu on https://52306.digitalsports.com/, minus sports Nordonia does not offer
// (field hockey, lacrosse, fall boys volleyball), plus girls wrestling.
//   site   = how the team is named on the digital sports site menu
//   slugs  = team-page slugs on nordoniaknightsathletics.org (/teams/<slug>/varsity-NN/schedule)
//   urls   = schedule pages supplied directly (read first, before any automatic discovery)
//   mp     = MaxPreps path candidates (tried in order)
//   meet   = scored by placings/times; meetOnly = every event is a multi-team meet (no "vs / at")

export const MAXPREPS = 'https://www.maxpreps.com/oh/macedonia/nordonia-knights/';
export const PRIMARY_SITE = 'https://nordoniaknightsathletics.org/';

const BOWLING_POST = `${PRIMARY_SITE}news/upcoming-bowling-schedule-for-the-2026-27-season-6acf7be682ca7372142139bf`;
const MILESPLIT = 'https://oh.milesplit.com/teams/10158-nordonia';

export const SPORTS = [
  { name: 'Football', gender: 'Boys', site: 'Football', slugs: ['football'], mp: ['football'], season: 'Fall' },
  { name: 'Boys Cross Country', gender: 'Boys', site: 'Cross Country', slugs: ['boys-cross-country'], mp: ['cross-country'], season: 'Fall', meet: 'xc', meetOnly: true, milesplit: 'Cross Country' },
  { name: 'Girls Cross Country', gender: 'Girls', site: 'Cross Country', slugs: ['girls-cross-country'], mp: ['cross-country/girls', 'cross-country'], season: 'Fall', meet: 'xc', meetOnly: true, milesplit: 'Cross Country' },
  { name: 'Boys Soccer', gender: 'Boys', site: 'Soccer', slugs: ['boys-soccer'], mp: ['soccer'], season: 'Fall' },
  { name: 'Girls Soccer', gender: 'Girls', site: 'Soccer', slugs: ['girls-soccer'], mp: ['soccer/girls'], season: 'Fall' },
  { name: 'Boys Golf', gender: 'Boys', site: 'Golf', slugs: ['boys-golf'], urls: [`${PRIMARY_SITE}teams/boys-golf/varsity-62/schedule`], mp: ['golf'], season: 'Fall', meet: 'golf', meetOnly: true },
  { name: 'Girls Golf', gender: 'Girls', site: 'Golf', slugs: ['girls-golf'], urls: [`${PRIMARY_SITE}teams/girls-golf/varsity-64/schedule`], mp: ['golf/girls'], season: 'Fall', meet: 'golf', meetOnly: true },
  { name: 'Girls Tennis', gender: 'Girls', site: 'Tennis', slugs: ['girls-tennis'], mp: ['tennis/girls'], season: 'Fall' },
  { name: 'Girls Volleyball', gender: 'Girls', site: 'Volleyball', slugs: ['girls-volleyball'], mp: ['volleyball/girls', 'volleyball'], season: 'Fall' },
  { name: 'Boys Basketball', gender: 'Boys', site: 'Basketball', slugs: ['boys-basketball'], mp: ['basketball'], season: 'Winter' },
  { name: 'Girls Basketball', gender: 'Girls', site: 'Basketball', slugs: ['girls-basketball'], mp: ['basketball/girls'], season: 'Winter' },
  { name: 'Boys Bowling', gender: 'Boys', site: 'Bowling', slugs: ['boys-bowling'], urls: [BOWLING_POST], mp: ['bowling'], season: 'Winter', meet: 'bowling' },
  { name: 'Girls Bowling', gender: 'Girls', site: 'Bowling', slugs: ['girls-bowling'], urls: [BOWLING_POST], mp: ['bowling/girls'], season: 'Winter', meet: 'bowling' },
  { name: 'Ice Hockey', gender: 'Boys', site: 'Ice Hockey', slugs: ['ice-hockey', 'boys-ice-hockey'], mp: ['ice-hockey'], season: 'Winter' },
  { name: 'Boys Swimming', gender: 'Boys', site: 'Swimming', slugs: ['boys-swimming'], urls: [`${PRIMARY_SITE}teams/boys-swimming/varsity-84/schedule`], mp: ['swimming-and-diving', 'swimming'], season: 'Winter', meet: 'swim' },
  { name: 'Girls Swimming', gender: 'Girls', site: 'Swimming', slugs: ['girls-swimming'], urls: [`${PRIMARY_SITE}teams/girls-swimming/varsity-85/schedule`], mp: ['swimming-and-diving/girls', 'swimming/girls'], season: 'Winter', meet: 'swim' },
  { name: 'Boys Wrestling', gender: 'Boys', site: 'Wrestling', slugs: ['boys-wrestling', 'wrestling'], urls: [`${PRIMARY_SITE}news/upcoming-boys-wrestling-schedule-for-the-2026-27-season-6acf7fe601814c3d120bc289`], mp: ['wrestling'], season: 'Winter', meet: 'wrestling' },
  { name: 'Girls Wrestling', gender: 'Girls', site: 'Wrestling', slugs: ['girls-wrestling'], urls: [`${PRIMARY_SITE}teams/girls-wrestling`], mp: ['wrestling/girls'], season: 'Winter', meet: 'wrestling' },
  { name: 'Indoor Track', gender: 'Mixed', site: 'Indoor Track', slugs: ['indoor-track', 'mixed-indoor-track'], mp: [], season: 'Winter', meet: 'indoor', meetOnly: true, milesplit: 'Indoor Track & Field' },
  { name: 'Boys Baseball', gender: 'Boys', site: 'Baseball', slugs: ['boys-baseball', 'baseball'], mp: ['baseball'], season: 'Spring' },
  { name: 'Softball', gender: 'Girls', site: 'Softball', slugs: ['softball', 'girls-softball'], mp: ['softball'], season: 'Spring' },
  { name: 'Boys Tennis', gender: 'Boys', site: 'Tennis', slugs: ['boys-tennis'], mp: ['tennis'], season: 'Spring' },
  { name: 'Boys Volleyball', gender: 'Boys', site: 'Volleyball (Spring)', slugs: ['boys-volleyball'], mp: ['volleyball/boys'], season: 'Spring' },
  { name: 'Boys Track and Field', gender: 'Boys', site: 'Track And Field', slugs: ['boys-track-and-field', 'boys-track-field', 'boys-track'], mp: ['track-and-field'], season: 'Spring', meet: 'track', meetOnly: true, milesplit: 'Outdoor Track & Field' },
  { name: 'Girls Track and Field', gender: 'Girls', site: 'Track And Field', slugs: ['girls-track-and-field', 'girls-track-field', 'girls-track'], mp: ['track-and-field/girls', 'track-and-field'], season: 'Spring', meet: 'track', meetOnly: true, milesplit: 'Outdoor Track & Field' },
];

export const SPORT_NAMES = SPORTS.map((s) => s.name);
export const MILESPLIT_TEAM = MILESPLIT;

/** Sports scored by placings/times or tournaments instead of plain game scores. */
export const MEET_BASED = new Set(SPORTS.filter((s) => s.meet).map((s) => s.name));
