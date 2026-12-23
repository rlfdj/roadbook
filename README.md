# Roadbook

A personal marathon-training companion that takes one runner from no running, or some running, to a marathon. It is a web app you install on your phone. It runs entirely on your device: no account, no server, no subscription, no AI service and no tracking.

![Today, plan, guided run and session screens in the light theme](docs/images/phone-light.png)

*Screens show generated test data, not a real person's training.*

## What it does

| Area | Included |
|---|---|
| Plan | Three starting levels, a 52-week schedule built from your answers, dated races or a projected goal, recovery weeks, taper and post-race recovery |
| Calendar | Day, week, month and year views. Move, change, skip, repeat a week, pause, mark days as unavailable, export to a calendar app |
| Coach | 15 written rules that look at pain, illness, missed sessions, load, effort and race date. Each suggestion shows its evidence and the exact changes before you accept |
| Guided workouts | Warm-up, run and cool-down as one session, with timers, spoken cues, lap and split times, and recovery after an interruption |
| Library | 78 strength, warm-up, mobility, stretching and rolling exercises, each with written technique and at least one checked video; 15 running-workout guides |
| Tracking | Phone GPS, manual entry, and import from Apple Health, GPX, TCX, FIT, CSV and JSON |
| Daily | Readiness check-in, steps, pain log, journal |
| Analysis | Distance, time, load, pace, heart rate, records and milestones, calculated only from what you recorded |
| Race | Pacing and splits, fuelling schedule, taper, packing list, race-morning timeline |
| Support | Weather and air quality for the UAE and elsewhere, shoes, calculators, fuelling, injury and safety guides |
| Data | Encrypted or plain backups, restore, CSV and GPX export, selective deletion, full reset |

## Put it on your phone

You need a GitHub account. It takes about ten minutes.

1. Create a new repository on GitHub, for example `roadbook`. On a free account GitHub Pages needs the repository to be public. That is safe here: the repository holds only the app. Your training data never leaves your phone.
2. Push this folder to it:
   ```sh
   git init -b main
   git add .
   git commit -m "Roadbook 1.0"
   git remote add origin https://github.com/YOUR-NAME/roadbook.git
   git push -u origin main
   ```
3. In the repository open **Settings, Pages** and set **Source** to **GitHub Actions**.
4. Open the **Actions** tab. If the first run failed because Pages was not switched on yet, choose **Re-run all jobs**.
5. Open `https://YOUR-NAME.github.io/roadbook/` in Safari on your iPhone. Tap **Share**, then **Add to Home Screen**.
6. Open Roadbook from the new icon **before** you set up your plan. On iPhone the installed app keeps its own data, separate from Safari.

The app uses relative paths, so any repository name works without changing a setting. A custom domain works too.

## Run it on a computer

Node 22.18 or newer.

```sh
npm ci
npm run dev        # development server
npm test           # unit tests
npm run build      # type check and production build into dist/
npm run e2e        # browser tests against dist/, needs Chrome (set CHROME to its path if it is not in /usr/bin)
```

GPS, installation and offline use need HTTPS or `localhost`. Opening `dist/index.html` from the file system does not work.

## Good to know before you rely on it

- **GPS runs only while the screen is on and Roadbook is open.** iOS stops web apps in the background. For runs with the phone in a pocket, record on your watch and import.
- **There is no live link to Apple Watch or Apple Health.** Apple gives web apps no access. You import an export file, or paste daily steps from a Shortcut.
- **Reminders appear only while the app is open.** For alerts when it is closed, export the plan to your calendar.
- **Your data exists only on this device.** Make a backup every couple of weeks. The app reminds you.
- **It has not been tested on a physical iPhone or Apple Watch.** See [Testing](docs/TESTING.md) for what was tested and a 20-minute device checklist.

Roadbook gives general training guidance. It does not diagnose injuries or illness and does not replace a doctor or physiotherapist.

## Documentation

| Document | Contents |
|---|---|
| [Training engine](docs/TRAINING-ENGINE.md) | Every rule, number and source behind the plan and the coach |
| [Architecture](docs/ARCHITECTURE.md) | Code layout, data model, offline behaviour, security |
| [Design](docs/DESIGN.md) | Concept, design system and the design audit |
| [Videos](docs/VIDEOS.md) | How the videos were checked, and the full list |
| [Apple Health](docs/APPLE-HEALTH.md) | Export and import, step by step |
| [Backup and restore](docs/BACKUP.md) | Safekeeping, and moving to another device |
| [Compatibility](docs/COMPATIBILITY.md) | Browsers, devices and which feature works where |
| [Testing](docs/TESTING.md) | What was tested, what was not, and the iPhone checklist |
| [Limitations](docs/LIMITATIONS.md) | What the platform prevents, and the alternative used |
| [Checklist](docs/CHECKLIST.md) | Each acceptance criterion with its status |
| [Maintenance](docs/MAINTENANCE.md) | Updates, video checks and ideas for later |

## Credits

Typeface: [Overpass](https://github.com/RedHatOfficial/Overpass), SIL Open Font Licence, included in `public/overpass-LICENSE.txt`. Weather and air quality: [Open-Meteo](https://open-meteo.com/) (CC BY 4.0, free for non-commercial use). Optional street map: © OpenStreetMap contributors. Exercise videos belong to their creators and play from YouTube; none are copied here.

No licence is attached to the source code. Add one if you want others to reuse it.
