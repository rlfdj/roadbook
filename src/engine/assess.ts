import type { Assessment, Level } from './types';

export const LEVEL_NAME: Record<Level, string> = { starting: 'Starting out', building: 'Building', established: 'Established' };
export const LEVEL_ABOUT: Record<Level, string> = {
  starting: 'Little or no recent running. Begins with walk-run sessions measured in minutes, and adds distance only once 30 minutes of running feels comfortable.',
  building: 'You can run for 20 minutes or more, but your volume or consistency is still growing. Three or four runs a week, mostly easy.',
  established: 'You run at least three times a week and have for months. Four or more runs, with faster sessions placed around the long run.',
};

/** Thresholds are documented in docs/TRAINING-ENGINE.md. */
export function assess(a: Assessment): { level: Level; reasons: string[] } {
  const r: string[] = [];
  if (a.runsPerWeek < 1) r.push('You are not running at the moment, so the plan starts from walk-run sessions.');
  if (a.continuousMin < 20) r.push(a.continuousMin > 0 ? `You can run for about ${a.continuousMin} minutes without stopping. The next level begins at 20.` : 'You have not run continuously yet, so running is introduced in one-minute blocks.');
  if (a.weeksOff >= 8) r.push(`You have been away from running for ${a.weeksOff} weeks. After eight weeks bones and tendons need a fresh introduction, even if your fitness returns quickly.`);
  if (r.length) return { level: 'starting', reasons: r };

  const miss: string[] = [];
  if (a.runsPerWeek < 3) miss.push('three runs a week');
  if (a.weeklyKm < 25) miss.push('25 km a week');
  if (a.longestKm < 10) miss.push('a recent run of 10 km');
  if (a.monthsConsistent < 3) miss.push('three months of steady training');
  if (a.weeksOff >= 2) miss.push('no recent break of two weeks or more');
  if (miss.length) return { level: 'building', reasons: [
    `You can run continuously for ${a.continuousMin} minutes, so walk-run sessions are not needed.`,
    `The next level looks for ${miss.length > 1 ? miss.slice(0, -1).join(', ') + ' and ' + miss[miss.length - 1] : miss[0]}.`] };
  return { level: 'established', reasons: [
    `You run ${a.runsPerWeek} times and about ${Math.round(a.weeklyKm)} km a week, and have done so for ${a.monthsConsistent} months or more.`,
    `Your longest recent run is ${a.longestKm} km, enough to start faster sessions safely.`] };
}
/** Fraction of previous load to resume at after time off. */
export const returnFactor = (weeksOff: number) => weeksOff < 1 ? 1 : weeksOff < 2 ? 0.8 : weeksOff < 4 ? 0.65 : weeksOff < 8 ? 0.5 : 0.35;
