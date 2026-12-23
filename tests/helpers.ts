import { generatePlan } from '../src/engine/plan';
import { paceModel } from '../src/engine/paces';
import type { Assessment, Level, Profile, Race } from '../src/engine/types';

export const FROM = '2026-12-28';
export const mkProfile = (level: Level, o: Partial<Profile> = {}): Profile => {
  const a: Record<Level, Assessment> = {
    starting: { experience: 'none', continuousMin: 1, walk30: true, runsPerWeek: 0, weeklyKm: 0, longestKm: 0, monthsConsistent: 0, weeksOff: 0 },
    building: { experience: 'some', continuousMin: 35, walk30: true, runsPerWeek: 2, weeklyKm: 14, longestKm: 7, monthsConsistent: 2, weeksOff: 0 },
    established: { experience: 'regular', continuousMin: 90, walk30: true, runsPerWeek: 5, weeklyKm: 42, longestKm: 16, monthsConsistent: 10, weeksOff: 0, recentRace: { dist: '10k', sec: 3000 } } };
  return { createdAt: FROM, level, suggestedLevel: level, levelReasons: [], assessment: a[level], assessedOn: FROM, availableDays: [0, 1, 3, 5, 6], longDay: 5, weekdayMin: 60, longMin: 240, place: 'both', equipment: ['band', 'dumbbell', 'roller'], limitations: [], goalDist: 'marathon', hotSummers: true, startDate: FROM, ...o };
};
export const mkPlan = (p: Profile, races: Race[] = [], extra = {}) => generatePlan({ profile: p, races, blocks: [], pace: paceModel(p), from: FROM, ...extra });
