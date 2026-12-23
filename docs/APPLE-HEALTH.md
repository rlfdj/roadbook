# Apple Watch and Apple Health

A web app cannot connect to an Apple Watch or read Apple Health. Apple offers that only to native apps. Roadbook imports files instead, on the device, without uploading them.

## Full export: workouts, routes, steps, sleep, heart rate

1. Record runs with the Workout app on your watch as usual.
2. On the iPhone open **Health** and tap your picture at the top right.
3. Scroll down, tap **Export All Health Data** and confirm. This can take several minutes.
4. Choose **Save to Files**.
5. In Roadbook open **More, Data and backup, Import**. Choose how far back to read, then pick `export.zip`.
6. Check the preview, untick anything you do not want, and tap **Import**.
7. Delete the ZIP from Files. It contains all your health data, not only running.

Menu names can differ between iOS versions. Once a week is a comfortable rhythm.

### What is read

Workouts, routes, steps, walking and running distance, heart rate, resting heart rate, heart-rate variability, sleep and VO₂ max estimates. Everything else in the file is ignored.

### Double counting

| Case | What happens |
|---|---|
| Phone and watch both counted steps | For each quarter of an hour the larger count is used, never the sum. This can differ slightly from the Health app, which uses your source priority |
| The same workout from two sources | The more complete one is kept |
| You recorded the run in Roadbook too | The import adds heart rate or a route to your entry instead of creating a second one |
| You import the same export again | Known workouts are skipped |

An imported run on a day with a planned run is matched to it. **Earlier imports** has a button that removes everything one import added.

### If it does not work

- *Nothing found in the chosen period:* choose a longer period.
- *Could not be read:* the export was probably interrupted. Create it again.
- *The page closes on a very large export:* unzip it on a computer and import `export.xml` there, then move the data with a backup. Routes are in the ZIP only.

## Daily steps with a Shortcut

Quicker for a daily habit. Build it once in the Shortcuts app; the same steps are in Roadbook under **Import, Daily steps with a Shortcut**.

1. **Find Health Samples:** type Steps, start date in the last 7 days, group by Day.
2. **Repeat with Each** over the result.
3. Inside it, **Text**: start date as `yyyy-MM-dd`, a comma, then the value.
4. After it, **Combine Text** with new lines.
5. **Copy to Clipboard**.

Run it and paste under **Paste from a Shortcut**. Each line looks like `2026-12-22,8421`.

## Other watches and apps

Garmin, COROS, Polar, Suunto, Strava and others can export single activities as FIT, TCX or GPX. Import those files in the same place.

## Testing note

The importer was tested with files built to Apple's published structure, including a ZIP with routes and duplicate sources. It has not been run on a real export yet. If yours shows something odd, compare one day with the Health app before relying on the totals.
