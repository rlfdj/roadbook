# Maintenance

## Routine

| When | What |
|---|---|
| Every 3 months | `npm run videos:check`. Replace anything reported as gone |
| Every 6 months | `npm outdated`, update, then `npm test`, `npm run build`, `npm run e2e` |
| After an iOS update | Repeat the device checklist in [Testing](TESTING.md) |

Pushing to `main` tests, builds and publishes. If a test fails, the live version stays as it is. The app then offers "New version ready" the next time it is opened online.

## Rules that protect your data

- **Never edit a released migration** in `store/db.ts`. Add a new one at the end.
- When a stored shape changes, raise `FORMAT` in `store/backup.ts` and upgrade older files in `check()`.
- Do not rename the database.
- Make a backup before you deploy a change to storage.

## Common changes

| Change | Where |
|---|---|
| A training number | Constants at the top of `engine/plan.ts`. Run the tests, then update `TRAINING-ENGINE.md`. Rebuild the plan in the app for it to take effect |
| A new coach rule | `engine/coach.ts`, with a test in `tests/rules.test.ts` |
| A new exercise | `data/strength.ts` or `data/mobility.ts`, plus a video. A test fails if the text or video is missing |
| Colours and spacing | The first lines of `styles/app.css` |
| Icons for the home screen | `scripts/icons.mjs`, then `npm run icons` |

`e2e/audit.mjs` fills a test browser with 14 weeks of generated training and saves screenshots to `/tmp/audit`. Use it to review design changes. That data never reaches the app.

## Ideas for later, in order of value

1. Try the importer on several real Apple Health exports and add any odd cases as tests.
2. A thin native iOS wrapper. This is the only way to get background GPS and direct HealthKit access. The engine, data and screens could be reused.
3. Arabic, with right-to-left layout.
4. Structured workout export for watches that accept files.
