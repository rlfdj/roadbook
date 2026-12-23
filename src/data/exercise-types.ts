export type Equip = 'band' | 'dumbbell' | 'kettlebell' | 'gym' | 'roller';
export type Area = 'foot' | 'achilles' | 'shin' | 'knee' | 'hamstring' | 'hip' | 'back' | 'shoulder';
export type Category = 'strength' | 'activation' | 'dynamic' | 'drill' | 'mobility' | 'static' | 'rolling' | 'recovery' | 'balance';
export type Pattern = 'squat' | 'single' | 'hinge' | 'hamstring' | 'calf' | 'soleus' | 'foot' | 'hip' | 'adductor' | 'core-front' | 'core-side' | 'core-rotation' | 'push' | 'pull' | 'carry' | 'balance' | 'power';
export interface Exercise {
  id: string; name: string; cat: Category; pattern?: Pattern;
  muscles: string[]; equip: Equip[]; needs: string; level: 1 | 2 | 3;
  start: string; posture: string; steps: string[]; breathing: string; tempo: string; rom: string;
  /** default prescription: reps or seconds, per side where relevant */
  dose: { sets: number; reps?: number; sec?: number; perSide?: boolean; rest: number };
  benefit: string; mistakes: [string, string][]; easier: string; harder: string; subs: string[];
  avoid: Area[]; stop: string;
}
export const CATEGORY_NAME: Record<Category, string> = { strength: 'Strength', activation: 'Muscle activation', dynamic: 'Dynamic warm-up', drill: 'Running drills', mobility: 'Mobility', static: 'Static stretching', rolling: 'Foam rolling', recovery: 'Active recovery', balance: 'Balance and stability' };
