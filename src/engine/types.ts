/** Shared domain types. Distances are kilometres, durations are seconds unless a name says minutes,
 *  calendar days are local 'YYYY-MM-DD' strings, instants are ISO-8601 UTC strings. */
export type ISODate = string;
export type Level = 'starting' | 'building' | 'established';
export type RaceDist = '5k' | '10k' | 'half' | 'marathon';
export type Equip = 'band' | 'dumbbell' | 'kettlebell' | 'gym' | 'roller';
export type Area = 'foot' | 'achilles' | 'shin' | 'knee' | 'hamstring' | 'hip' | 'back' | 'shoulder';

export type RunType = 'walkrun' | 'easy' | 'recovery' | 'long' | 'tempo' | 'threshold' | 'interval'
  | 'fartlek' | 'hills' | 'progression' | 'mp' | 'assessment' | 'race';
export type SessionType = RunType | 'walk' | 'strength' | 'mobility' | 'cross' | 'rest';

export type Phase = 'foundation' | 'base' | 'endurance' | 'specific' | 'peak' | 'taper' | 'race' | 'recovery';

export interface Segment {
  kind: 'warm' | 'walk' | 'easy' | 'steady' | 'hard' | 'float' | 'cool' | 'stride';
  label: string;
  /** exactly one of sec / km is set */
  sec?: number;
  km?: number;
  rpe: number;
  /** min/km range in seconds, only when a pace model exists */
  pace?: [number, number];
}

export interface StrengthRx { ex: string; sets: number; reps?: number; sec?: number; perSide?: boolean; rest: number; rpe: number; note?: string }
export interface StrengthPlan { focus: 'adapt' | 'build' | 'strong' | 'maintain' | 'light'; items: StrengthRx[] }

export interface PlannedSession {
  id: string;
  date: ISODate;
  type: SessionType;
  title: string;
  objective: string;
  phase: Phase;
  week: number;
  km: number;
  min: number;
  rpe: [number, number];
  pace?: [number, number];
  segments: Segment[];
  strength?: StrengthPlan;
  routine?: string;
  warmup?: string;
  cooldown?: string;
  warmupWhy?: string;
  key?: boolean;
  optional?: boolean;
  raceId?: string;
  alternatives: string[];
  status: 'planned' | 'done' | 'skipped';
  modified?: boolean;
  origDate?: ISODate;
  activityId?: string;
  note?: string;
}

export interface PlanWeek {
  index: number;
  start: ISODate;
  phase: Phase;
  phaseWeek: number;
  phaseLen: number;
  recovery: boolean;
  km: number;
  longKm: number;
  min: number;
  focus: string;
  note?: string;
  heat?: boolean;
}

export interface Plan {
  id: string;
  version: number;
  createdAt: string;
  startDate: ISODate;
  goal: RaceDist;
  /** race date the plan is built towards; projected when the runner has not set one */
  goalDate: ISODate;
  goalProjected: boolean;
  weeks: PlanWeek[];
  sessions: PlannedSession[];
  milestones: { dist: RaceDist; date: ISODate; kind: 'race' | 'milestone' | 'projected' }[];
  warnings: string[];
}

export interface Assessment {
  experience: 'none' | 'some' | 'lapsed' | 'regular';
  continuousMin: number;
  walk30: boolean;
  runsPerWeek: number;
  weeklyKm: number;
  longestKm: number;
  monthsConsistent: number;
  weeksOff: number;
  recentRace?: { dist: RaceDist; sec: number; date?: ISODate };
}

export interface Profile {
  createdAt: string;
  level: Level;
  suggestedLevel: Level;
  levelReasons: string[];
  assessment: Assessment;
  assessedOn: ISODate;
  /** 0 = Monday … 6 = Sunday */
  availableDays: number[];
  longDay: number;
  runDays?: number;
  weekdayMin: number;
  longMin: number;
  place: 'outdoor' | 'indoor' | 'both';
  equipment: Equip[];
  limitations: Area[];
  birthYear?: number;
  maxHr?: number;
  restHr?: number;
  goalDist: RaceDist;
  goalDate?: ISODate;
  goalSec?: number;
  hotSummers: boolean;
  startDate: ISODate;
}

export interface Split { km: number; sec: number; elevGain?: number }

export type ActivitySource = 'gps' | 'manual' | 'timer' | 'apple-health' | 'gpx' | 'tcx' | 'fit' | 'csv' | 'json';
export interface Activity {
  id: string;
  type: SessionType;
  /** true for anything that counts as running distance */
  start: string;
  /** minutes east of UTC where the activity happened */
  tz: number;
  date: ISODate;
  sec: number;
  movingSec?: number;
  km?: number;
  avgHr?: number;
  maxHr?: number;
  elevGain?: number;
  cadence?: number;
  kcal?: number;
  rpe?: number;
  feel?: 'easier' | 'expected' | 'harder';
  energy?: number;
  mood?: number;
  pain?: { area: Area | 'other'; score: number; gait?: boolean };
  notes?: string;
  shoeId?: string;
  source: ActivitySource;
  sourceName?: string;
  sessionId?: string;
  splits?: Split[];
  laps?: { km: number; sec: number }[];
  hasRoute?: boolean;
  treadmill?: boolean;
  distanceEstimated?: boolean;
  strengthLog?: { ex: string; sets: { reps?: number; sec?: number; kg?: number }[] }[];
  fuel?: FuelLog;
  weather?: { tempC: number; rh: number; hi: number };
  completedShare?: number;
}

export interface FuelLog { carbsG?: number; fluidMl?: number; sodiumMg?: number; products?: string; stomach?: number; notes?: string }

export interface CheckIn {
  date: ISODate;
  sleep: number; energy: number; soreness: number; stress: number; fatigue: number; motivation: number;
  pain: number; painArea?: Area | 'other'; gait: boolean;
  illness: 'none' | 'mild' | 'chest-fever' | 'recovering';
  redFlags: string[];
  score: number;
  verdict: Verdict;
}
export type Verdict = 'go' | 'modify' | 'postpone' | 'skip' | 'stop';

export interface PainLog { id: string; date: ISODate; area: Area | 'other'; score: number; when: 'during' | 'after' | 'rest' | 'morning'; gait: boolean; notes?: string }

export interface Race { id: string; name: string; dist: RaceDist; date: ISODate; time?: string; goalSec?: number; primary: boolean; place?: string; notes?: string;
  checklist?: Record<string, boolean>; resultSec?: number; carbsPerHour?: number }

export interface Block { id: string; kind: 'pause' | 'unavailable' | 'event'; reason?: 'holiday' | 'travel' | 'illness' | 'injury' | 'recovery' | 'other'; from: ISODate; to: ISODate; title: string }

export interface DayStat { id: string; date: ISODate; source: 'imported' | 'manual' | 'estimated'; sourceName?: string; steps?: number; km?: number;
  sleepMin?: number; restHr?: number; hrv?: number; vo2?: number }

export interface Shoe { id: string; name: string; bought?: ISODate; startKm: number; remindKm?: number; retired?: boolean; notes?: string; kind?: 'shoe' | 'other' }

export interface TrackPoint { t: number; lat: number; lon: number; ele?: number; acc?: number; gap?: boolean; hr?: number }

export const RACE_KM: Record<RaceDist, number> = { '5k': 5, '10k': 10, half: 21.0975, marathon: 42.195 };
export const RACE_NAME: Record<RaceDist, string> = { '5k': '5 km', '10k': '10 km', half: 'Half marathon', marathon: 'Marathon' };
export const RUN_TYPES: SessionType[] = ['walkrun', 'easy', 'recovery', 'long', 'tempo', 'threshold', 'interval', 'fartlek', 'hills', 'progression', 'mp', 'assessment', 'race'];
export const isRun = (t: SessionType) => RUN_TYPES.includes(t);
export const QUALITY: SessionType[] = ['tempo', 'threshold', 'interval', 'fartlek', 'hills', 'progression', 'mp'];
export const isQuality = (t: SessionType) => QUALITY.includes(t);
