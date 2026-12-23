# Implementation checklist

**Done**: built and covered by an automated test or a documented check. **Constrained**: built as far as the platform allows. **Needs device**: built, but the result depends on hardware that was not available.

| Acceptance criterion | Status | Evidence |
|---|---|---|
| Three experience levels, each with a yearly plan | Done | Unit and browser tests |
| Plans adapt to availability and race goals | Done | Unit and browser tests |
| Workout history survives rebuilding | Done | Browser test |
| Missed workouts handled conservatively | Done | Coach tests: nothing is made up |
| Readiness changes recommendations | Done | Unit and browser tests |
| Demonstration for every strength, warm-up, mobility, stretching, cool-down and rolling exercise | Done, with limits | 78 of 78, as a looping figure drawn on the device. Poses were reviewed on screen, not by a coach or physiotherapist |
| Instructions on posture, movement, mistakes and safety | Done | A test fails if any is missing |
| Warm-up, run and cool-down as one session | Done | Browser test |
| Timers | Done | Browser test with a frozen page |
| Manual entry | Done | Browser test |
| GPS permissions, interruptions, inaccurate data | Needs device | Tests with simulated positions |
| GPS with the screen off | Constrained | Not possible in a web app. Watch import instead |
| Apple Health records and duplicates | Needs real export | Tests with a generated export |
| Live Apple Watch or HealthKit link | Constrained | Not available to web apps |
| Steps without double counting | Done | Unit tests |
| Metrics only from recorded data | Done | Unit tests, empty states |
| Offline essentials | Done | Browser test |
| Backup and restore | Done | Unit and browser tests |
| Empty data handled | Done | Crawl of a new installation |
| No private data in the deployment | Done | Only app files are built. Ignore rules for personal files |
| Builds for GitHub Pages, works under a subpath | Done locally | Not yet published |
| PWA installation | Needs device | Manifest, icons and service worker in place; offline tested in Chrome |
| iPhone screen sizes, desktop | Done | Overflow tests and screenshots |
| Light and dark themes | Done | Reviewed separately |
| No dead controls or placeholders | Done | Every link followed; main controls used in tests. Not every button has its own test |
| No misleading readings | Done | Estimates labelled, gaps shown |
| Design audit | Done | Self-review in Design |
| Background notifications | Constrained | Calendar alerts instead |
| Device sync | Constrained | Backup file instead |
