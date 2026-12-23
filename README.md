# Marathon training calendar

A beginner's plan for a marathon on Saturday 18 December 2027, as one plain page: what to do today, a calendar, dumbbell strength days and rest days. Each exercise has a looping animation and written steps.

- `src/plan.ts`: every day of the 51 weeks. Change distances here.
- `src/data`: the exercises, their written steps and their movements.
- `src/figure`: draws the animated figure.
- `src/main.ts`, `src/style.css`: the page.

```sh
npm ci
npm run dev     # try it locally
npm test        # checks the plan and the animations
npm run build   # builds into dist/
```

Pushing to `main` publishes the page with GitHub Pages. Done and missed marks are saved only in the browser you use.
