# Training engine

The plan, the coach and the daily check-in are ordinary rules in `src/engine/`. They have no randomness and no outside service: the same answers always give the same plan. The names below match the `RULE` comments in `plan.ts`.

Two kinds of rule are mixed here, and the difference matters. **Evidence** means a study or consensus statement supports it. **Practice** means it is common coaching practice with a number chosen for this app. Individual numbers, such as 76% volume in a recovery week, are always practice.

## 1. Choosing a level (`assess.ts`)

| Level | Conditions |
|---|---|
| Starting out | Any one of: less than one run a week, cannot run 20 minutes without stopping, or 8 or more weeks away |
| Building | Can run 20 minutes, but misses at least one of the conditions below |
| Established | All of: 3 runs a week, 25 km a week, a recent 10 km run, 3 steady months, no break of 2 weeks or more |

The app shows which answers decided the level, and you can choose another. Reassessment is suggested after 12 weeks with at least 75% of sessions done.

**After time off**, the starting load is a share of what you did before: under 1 week 100%, under 2 weeks 80%, under 4 weeks 65%, under 8 weeks 50%, longer 35%. *Practice.*

## 2. From zero to continuous running

`LADDER` has 12 steps, three sessions a week, one step a week:

8 × 1 min run / 2 min walk, 7 × 1.5/2, 6 × 2/2, 6 × 3/2, 5 × 4/2, 4 × 5/2, 4 × 6/1.5, 3 × 8/2, 3 × 10/1.5, 2 × 15/1, 25 min, 30 min.

If 30 minutes of walking is not comfortable yet, two weeks of brisk walking come first. **consolidation:** a recovery week repeats the step just completed and never adds a new one. Distance targets start only after the ladder ends.

## 3. Phases

Counted backwards from the race:

| Goal | Endurance | Race-specific | Peak | Taper | Recovery after |
|---|---|---|---|---|---|
| Marathon | 8 weeks | 7 | 4 | 3, race week included | 4 |
| Half | 5 | 5 | 2 | 2 | 2 |
| 10 km | 4 | 4 | – | 1 | 1 |
| 5 km | 3 | 4 | – | 1 | 1 |

All earlier time is aerobic base. Without a race date, the plan projects one: the weeks you need plus 2 spare. **race-season:** if you said your summers are hot, a projected half or full marathon falls between November and April.

## 4. How load grows

| Rule | What it does | Basis |
|---|---|---|
| **single-run** | No run is planned more than 10% beyond the longest of the previous 30 days. Below 5 km the step is 0.5 km; above 25 km at most 2.5 km | Evidence: a cohort of about 5,200 runners linked larger single-run jumps with more overuse injuries [frandsen] |
| **weekly-volume** | Grows by at most 10% (8% for established runners), or 1 km per running day up to 3 km, whichever is larger | Practice. Weekly percentage rules have weak evidence, so the single-run rule comes first |
| Recovery week | Every 4th week, or every 3rd for beginners, runners aged 55 or more, and anyone with two or more sensitive areas. 76% volume, 72% long run | Practice, in line with the IOC statement on load [ioc] |
| **long-run-wave** | Near the longest distances, big and moderate (78%) long runs alternate | Practice |
| Long-run ceiling | 32 km for a marathon, 19 km half, 14 km for 10 km, 10 km for 5 km. Never over 3 h 30 min, or the time you said you have | Practice |
| **honest-volume** | Progress continues from what a week could hold, not from an unreachable target | Practice |
| **run-days** | Beginners 3, later 4. Building 3 to 4. Established 4 to 6. Never more than your available days | Practice |
| **day-spacing** | Runs are spread as evenly as your days allow, around your chosen long-run day | Practice |

Peak weekly distance for a marathon is 48, 54 and 68 km by level, less if your available time does not allow it. An established runner who already runs more keeps up to 110% of their own volume.

## 5. Faster running

- **quality-gate:** beginners get no faster sessions until they have left the base phase and completed more than 7 weeks of continuous running. Building runners get one a fortnight late in the base phase, then one a week. Established runners get one, and two outside base with 5 or more running days.
- **one-hard-thing:** when the long run reaches 24 km, only one faster session shares the week.
- Faster sessions sit at least two days from the long run and from each other.
- **quality-rotation:** by phase and goal: fartlek, progression, hills, threshold, tempo, intervals, marathon effort. Repeats grow inside a fixed range.
- Hills are replaced if you reported a sensitive Achilles or train only indoors.
- Most running stays easy. In recreational runners an easy-dominant mix did at least as well as a harder one [munoz]. *Evidence, small study.*

A 5 km (or 3 km) check-in falls in a recovery week roughly every 9 to 12 weeks and updates your paces.

## 6. Taper, race and return

Marathon taper: about 72% of volume, then 52%, then race week, with a short sharpener kept. Reviews found the best results with volume cut by 41–60% over about two weeks while intensity stays [bosquet, wang]. *Evidence.* After a marathon, week 1 has no running, then about 22%, 38% and 52% of previous volume. *Practice.*

**Readiness.** Before a race is called realistic, the rules are run forward to see when you would reach these:

| Race | Long run | Week |
|---|---|---|
| 5 km | 4 km | 10 km |
| 10 km | 8 km | 17 km |
| Half | 16 km | 27 km |
| Marathon | 28 km, or 3 hours and at least 22 km for slower runners | 40 km |

If the date is too close, the app says so, gives the earliest realistic date, and suggests deferring or choosing a shorter race. It does not compress the build-up.

Examples from the test profiles, with five free days and hot summers:

| Profile | Weeks needed for a marathon | Projected marathon |
|---|---|---|
| Never run | 52 | January, about 55 weeks out |
| 14 km a week | 25 | November |
| 42 km a week | 12 | November (held back by the summer) |

For a complete beginner, one year ends close to marathon-ready and the race itself falls just after. That is intended.

## 7. Strength and support

**strength-placement:** two sessions a week in base and endurance, one in the race-specific phase (two for established runners), one in peak, taper and recovery weeks, none in race week. They avoid the day before the long run or a faster session. Strength training two to three times a week improves running economy [blagrove]. *Evidence.* The programme moves from learning movements to building, strength, then maintenance. Equipment, level and sensitive areas decide the exercise; anything unsuitable is swapped.

Each run gets a warm-up and cool-down that match it. Long static stretches stay out of warm-ups because they can briefly reduce power [behm]. Remaining days are mobility, optional cross-training or rest.

## 8. Paces and effort (`paces.ts`)

- Paces come from a recent race or check-in using the Daniels and Gilbert equations [daniels]. Without one, the plan uses effort only and shows no invented pace.
- Race predictions use Riegel's formula. Marathon predictions are given as a range and lean slower, because recreational runners usually finish behind the classic formula [vickers].
- Heart-rate zones use your measured maximum, or 208 − 0.7 × age [tanaka], marked as an estimate that can be off by 10 beats or more.

## 9. Daily check-in (`readiness.ts`)

Safety rules run first, in this order. The score is used only if none applies.

1. Any red-flag symptom (chest pain, fainting, unusual breathlessness and others): do not train, get medical advice.
2. Fever or chest symptoms: rest.
3. Pain of 6 or more, or pain that changes how you move: no running.
4. Pain of 3 to 5: reduce, and no fast running.
5. Mild illness: light only. Just recovered: reduced.
6. Score under 35: postpone a hard or long session, otherwise shorten.
7. Score under 55, or severe soreness: swap fast for easy, or shorten.
8. Otherwise: go.

The score is a weighted average of sleep (1.5), energy, soreness and fatigue (1.25 each), stress (1) and motivation (0.75). It organises your own answers and is not a medical measure.

## 10. Coach rules (`coach.ts`)

Checked in this order. A red flag hides everything else, and safety findings hide suggestions to train more.

| # | Trigger | Suggestion |
|---|---|---|
| 1 | Red-flag symptom in 14 days | Stop, clear 7 days |
| 2 | Fever or chest symptoms in 3 days | Clear 4 days |
| 3 | Pain 6+ or changed movement in 4 days; or same area on 3 days in 14 | Clear 5 days; or ease a week to 60% and get it checked |
| 4 | 7, 14 or 28 days without a run, with 2 or more missed | Restart at 80%, 65% or 50% |
| 5 | Under half of last week done; or one key run missed | Repeat the week; or carry on, nothing is made up |
| 6 | Next long run over 10% beyond the 30-day longest | Trim it |
| 7 | 7-day load over 1.5 times the 3-week average | Easy days. Shown as a rough guide and not an injury prediction |
| 8 | 3 of the last 5 easy runs rated 6 or more | Slow down, drop faster sessions for a week |
| 9 | 3 of the last 4 check-ins under 50 | Bring the recovery week forward |
| 10 | Speed per heartbeat down 6% or up 4% | Look for heat or fatigue; or note the progress |
| 11 | 3 weeks running over 120% of plan | Reassess instead of adding extra |
| 12 | Unusually many steps the day before a key run | Start gently |
| 13 | Race date looks unrealistic | Review the goal |
| 14 | 12 steady weeks since assessment | Reassess |
| 15 | Nothing above | Continue as planned |

Nothing changes until you accept, and you see the affected sessions first. Load is minutes × effort [foster].

**Rebuilding a plan** changes only today and later. Completed workouts are never altered. The new plan starts from what you really did in recent weeks.

## 11. Heat and air (`heat.ts`)

Heat index uses the US National Weather Service equation [nws]. In sun with UV 3 or more, 4 °C is added (the NWS says direct sun can add up to about 8 °C).

| Feels like | Advice |
|---|---|
| Under 27 °C | Normal |
| 27–31 °C | Run by effort, expect 10–20 s/km slower |
| 32–40 °C | Shorter and easier, 20–45 s/km slower |
| 41 °C or more | Indoors, or postpone |

A US air quality index above 100 means shorter and easier; above 150 means indoors or postpone. These limits are deliberately simple; the pace ranges are practice, not measurement.

## Sources

The app lists these with links under Learn. Papers were checked against their publisher, PubMed or PMC page when the app was built, mostly from abstracts. The Daniels and Gilbert equations were taken as commonly reproduced; the 1979 book itself was not consulted.

- **frandsen**: Schuster Brandt Frandsen J, et al. How much running is too much? Identifying high-risk running sessions in a 5200-person cohort study. Br J Sports Med 2025;59:1203–10. <https://pmc.ncbi.nlm.nih.gov/articles/PMC12421110>
- **bosquet**: Bosquet L, et al. Effects of tapering on performance: a meta-analysis. Med Sci Sports Exerc 2007;39:1358–65. <https://pubmed.ncbi.nlm.nih.gov/17762369/>
- **wang**: Wang Z, et al. Effects of tapering on performance in endurance athletes. PLoS One 2023;18:e0282838. <https://pubmed.ncbi.nlm.nih.gov/37163550/>
- **blagrove**: Blagrove RC, Howatson G, Hayes PR. Effects of strength training on the physiological determinants of middle- and long-distance running performance. Sports Med 2018;48:1117–49. <https://pmc.ncbi.nlm.nih.gov/articles/PMC5889786>
- **munoz**: Muñoz I, et al. Does polarized training improve performance in recreational runners? Int J Sports Physiol Perform 2014;9:265–72. <https://pubmed.ncbi.nlm.nih.gov/23752040/>
- **vickers**: Vickers AJ, Vertosick EA. An empirical study of race times in recreational endurance runners. BMC Sports Sci Med Rehabil 2016;8:26. <https://pmc.ncbi.nlm.nih.gov/articles/PMC5000509>
- **foster**: Haddad M, et al. Session-RPE method for training load monitoring (review of Foster 2001). Front Neurosci 2017;11:612. <https://www.frontiersin.org/articles/10.3389/fnins.2017.00612/full>
- **ioc**: Soligard T, et al. How much is too much? IOC consensus statement on load in sport and risk of injury. Br J Sports Med 2016;50:1030–41. <https://pubmed.ncbi.nlm.nih.gov/27535989/>
- **behm**: Behm DG, et al. Acute effects of muscle stretching on physical performance, range of motion, and injury incidence. Appl Physiol Nutr Metab 2016;41:1–11. <https://pubmed.ncbi.nlm.nih.gov/26642915/>
- **acsm-nutrition**: Academy of Nutrition and Dietetics, Dietitians of Canada, ACSM. Nutrition and Athletic Performance. 2016. <https://pubmed.ncbi.nlm.nih.gov/26917108/>
- **burke**: Burke LM, et al. Carbohydrates for training and competition. J Sports Sci 2011;29 Suppl 1:S17–27. <https://pubmed.ncbi.nlm.nih.gov/21660838/>
- **jeukendrup**: Jeukendrup A. A step towards personalized sports nutrition: carbohydrate intake during exercise. Sports Med 2014;44 Suppl 1:S25–33. <https://pmc.ncbi.nlm.nih.gov/articles/PMC4008807>
- **eah**: Hew-Butler T, et al. Statement of the 3rd International Exercise-Associated Hyponatremia Consensus Development Conference. Br J Sports Med 2015;49:1432–46. <https://bjsm.bmj.com/content/49/22/1432.long>
- **acsm-heat**: Roberts WO, et al. ACSM expert consensus statement on exertional heat illness. Curr Sports Med Rep 2021;20:470–84. <https://experts.umn.edu/en/publications/acsm-expert-consensus-statement-on-exertional-heat-illness-recogn/>
- **nws**: US National Weather Service. Heat index calculation (Rothfusz regression). <https://www.wpc.ncep.noaa.gov/heat_index/hi_equation.html>
- **nhs-injury**: NHS. Knee pain and other running injuries. <https://www.nhs.uk/live-well/exercise/knee-pain-and-other-running-injuries/>
- **acsm-screen**: Riebe D, et al. Updating ACSM’s recommendations for exercise preparticipation health screening. Med Sci Sports Exerc 2015;47:2473–9. <https://doi.org/10.1249/MSS.0000000000000664>
- **nigg**: Nigg BM, et al. Running shoes and running injuries: mythbusting and a proposal for two new paradigms. Br J Sports Med 2015;49:1290–4. <https://doi.org/10.1136/bjsports-2015-095054>
- **daniels**: Daniels J, Gilbert J. Oxygen Power: performance tables for distance runners. 1979. Equations as commonly reproduced. <https://en.wikipedia.org/wiki/Jack_Daniels_(coach)>
- **tanaka**: Tanaka H, Monahan KD, Seals DR. Age-predicted maximal heart rate revisited. J Am Coll Cardiol 2001;37:153–6. <https://doi.org/10.1016/S0735-1097(00)01054-8>
