# Backup and restore

Your training exists only in the browser storage of one device. Deleting the app from the home screen, clearing Safari's website data, or losing the phone deletes it. A backup file is the only copy.

## Make a backup

Open **More, Data and backup** and use the **Backup** section at the top. Add a password if the file will go to a cloud folder or by email. On iPhone choose **Save to Files**; iCloud Drive is a good place.

Do it every two weeks, before changing phones, before clearing browser data, and before a race. **Remind me** on the same screen sets how often the app asks.

With a password the file is encrypted with AES-256-GCM. **A forgotten password cannot be recovered.** Without one, anyone with the file can read your routes and health notes.

## Restore

Open **More, Data and backup** and choose a file under **Restore**. On a new device, use **Restore a backup** on the first screen. The app checks the file and shows what is in it first.

| Choice | Result |
|---|---|
| Replace | This device becomes a copy of the file |
| Merge | Adds what is missing here. Never overwrites existing records |

## Move to another device

There is no automatic sync. Make a backup on the old device, send the file by AirDrop or Files, open Roadbook on the new one, choose **Restore a backup**, then **Replace**. Record on one device from then on. If you did record on both, use **Merge**.

## Other exports

Workouts as CSV for Excel or Numbers, single routes as GPX, and the plan as a calendar file. These are for use elsewhere and cannot rebuild the app; only a backup can.

## Delete

The same screen deletes routes, the pain log or other groups separately, or everything. Backup files you saved are not affected.

## Never commit personal files

Backups, health exports and GPX files do not belong in the repository. `.gitignore` blocks the usual names, but check `git status` before you commit.
