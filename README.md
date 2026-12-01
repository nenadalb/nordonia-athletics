# Nordonia Knights Athletics

Phone-installable fan app for Nordonia High School (Macedonia, Ohio). 25 teams, one page: schedules, results, rosters,
coaches, directions, livestream links, change notifications. Uses the official Knights logo (`nordonia-logo.png`);
the workflow rebuilds the phone icons from it on every run.

## Setup
1. GitHub repo named **nordonia-athletics** (must match `BASE` in `vite.config.js`).
2. Upload every file in `upload-these-files/` to the repo root (flat, no folders). Overwrite the old ones.
3. `.github/workflows/site.yml` = contents of `PASTE-THIS-WORKFLOW.txt`.
4. Settings -> Pages -> Source: GitHub Actions. Actions -> Run workflow.

## Teams
Football; boys and girls cross country, soccer, golf, basketball, bowling, swimming, wrestling, track and field (girls
tennis, girls volleyball, softball, boys baseball, boys tennis, boys volleyball, ice hockey, indoor track).
Not offered by Nordonia and therefore not listed: field hockey, lacrosse, fall boys volleyball.
Team list lives in `sports.mjs`; edit it there.

## Where data comes from (first = highest priority)
- **https://nordoniaknightsathletics.org/events** (the all-teams events calendar) is read on every refresh and its entries are assigned to teams by the sport/gender in each title. It is a major source for upcoming events; the workflow runs every hour so changes and cancellations show up in the app.
- Pages you supplied are read first: boys/girls golf, boys/girls swimming, girls wrestling, the bowling post, the boys wrestling post (URLs in `sports.mjs`).
- Other teams: schedule pages on nordoniaknightsathletics.org are found by URL pattern (`/teams/<team>/<level>-<id>/schedule`) and by the site menu; then 52306.digitalsports.com.
- Cross country / track: MileSplit and Athletic.net, plus the Nordonia Track & Field Google site.
- MaxPreps and JoeEitel.com (football) cross-check scores. Only the current school year is shown; missing data stays labeled missing.

## If a team shows no schedule
After a run, open `source-snapshot.json` (the menu links found and the text of every page read) and the `health` block of
`data.json`. A `HTTP 403` there means the site refused the automated read.
