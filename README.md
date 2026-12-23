# First 42K

A beginner's plan for a marathon on Saturday 18 December 2027, in four tabs: Today, Calendar, Plan and Help. Today shows one exercise at a time with a 3D figure doing it, and written steps.

- `src/plan.ts`: every day of the 51 weeks. Change distances here.
- `src/timer.ts`, `src/clock.ts`: the countdowns for run and walk parts, holds and rests.
- `src/data`: the exercises, their written steps and their movements.
- `src/figure`: moves and draws the figure, with three.js. `hands.ts` closes the fingers round whatever is held.
- `src/assets`: the figure (`runner.glb`) and the recorded running and walking strides (`gait.json`).
- `src/main.ts`, `src/style.css`: the page.
- `src/sw.js`, `public`: the home screen icon, and the copy that opens without internet.

```sh
npm ci
npm run dev     # try it locally
npm test        # checks the plan and the animations
npm run build   # builds into dist/
```

Pushing to `main` publishes the page with GitHub Pages. Done and missed marks are saved only in the browser you use.

## Credits

- The font is [Barlow](https://github.com/jpt/barlow) by Jeremy Tribby, under the SIL Open Font License.
- The figure is built from the [MakeHuman](http://www.makehumancommunity.org) base mesh and rig, released under CC0.
- The running and walking come from the [CMU Graphics Lab Motion Capture Database](http://mocap.cs.cmu.edu), which is free for any use. The database was created with funding from NSF EIA-0196217.
