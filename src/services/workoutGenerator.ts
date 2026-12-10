import { EXERCISES, getExerciseById } from '../data/exercises';
import {
  DayPlan,
  EquipmentType,
  Exercise,
  ExperienceLevel,
  FitnessGoal,
  IntensityLevel,
  MuscleGroup,
  PlannedExercise,
  UserProfile,
  WeeklyPlan,
} from '../types';

interface DayTemplate {
  dayOfWeek: number;
  title: string;
  muscleGroups: MuscleGroup[];
  intensity: IntensityLevel;
}

const PUSH_PULL_LEGS_SPLIT: DayTemplate[] = [
  {
    dayOfWeek: 1,
    title: 'Peito, Ombros e Tríceps',
    muscleGroups: ['Peito', 'Ombros', 'Tríceps'],
    intensity: 'alta',
  },
  {
    dayOfWeek: 2,
    title: 'Costas e Bíceps',
    muscleGroups: ['Costas', 'Bíceps'],
    intensity: 'moderada',
  },
  {
    dayOfWeek: 3,
    title: 'Pernas e Glúteos',
    muscleGroups: ['Pernas', 'Glúteos'],
    intensity: 'alta',
  },
  {
    dayOfWeek: 4,
    title: 'Abdômen e Condicionamento',
    muscleGroups: ['Abdômen', 'Condicionamento'],
    intensity: 'leve',
  },
  {
    dayOfWeek: 5,
    title: 'Peito, Ombros e Tríceps (Foco Resistência)',
    muscleGroups: ['Peito', 'Ombros', 'Tríceps'],
    intensity: 'moderada',
  },
  {
    dayOfWeek: 6,
    title: 'Costas, Bíceps e Glúteos',
    muscleGroups: ['Costas', 'Bíceps', 'Glúteos'],
    intensity: 'moderada',
  },
];

const BEGINNER_BALANCED_SPLIT: DayTemplate[] = [
  {
    dayOfWeek: 1,
    title: 'Superiores — Empurrar',
    muscleGroups: ['Peito', 'Ombros', 'Tríceps'],
    intensity: 'moderada',
  },
  {
    dayOfWeek: 2,
    title: 'Inferiores — Pernas e Glúteos',
    muscleGroups: ['Pernas', 'Glúteos'],
    intensity: 'moderada',
  },
  {
    dayOfWeek: 3,
    title: 'Core e Condicionamento Leve',
    muscleGroups: ['Abdômen', 'Condicionamento'],
    intensity: 'leve',
  },
  {
    dayOfWeek: 4,
    title: 'Superiores — Costas e Braços',
    muscleGroups: ['Costas', 'Bíceps'],
    intensity: 'moderada',
  },
  {
    dayOfWeek: 5,
    title: 'Inferiores e Core',
    muscleGroups: ['Pernas', 'Glúteos', 'Abdômen'],
    intensity: 'moderada',
  },
  {
    dayOfWeek: 6,
    title: 'Condicionamento e Postura',
    muscleGroups: ['Condicionamento', 'Costas', 'Abdômen'],
    intensity: 'leve',
  },
];

const CONDITIONING_FAT_LOSS_SPLIT: DayTemplate[] = [
  {
    dayOfWeek: 1,
    title: 'Força Superiores + Core',
    muscleGroups: ['Peito', 'Ombros', 'Abdômen'],
    intensity: 'moderada',
  },
  {
    dayOfWeek: 2,
    title: 'HIIT e Condicionamento',
    muscleGroups: ['Condicionamento', 'Abdômen'],
    intensity: 'alta',
  },
  {
    dayOfWeek: 3,
    title: 'Pernas e Glúteos',
    muscleGroups: ['Pernas', 'Glúteos'],
    intensity: 'alta',
  },
  {
    dayOfWeek: 4,
    title: 'Costas, Bíceps e Recuperação Ativa',
    muscleGroups: ['Costas', 'Bíceps'],
    intensity: 'leve',
  },
  {
    dayOfWeek: 5,
    title: 'Metabólico — Peito, Tríceps e Cardio',
    muscleGroups: ['Peito', 'Tríceps', 'Condicionamento'],
    intensity: 'alta',
  },
  {
    dayOfWeek: 6,
    title: 'Inferiores e Abdômen',
    muscleGroups: ['Glúteos', 'Pernas', 'Abdômen'],
    intensity: 'moderada',
  },
];

function selectSplit(level: ExperienceLevel, goal: FitnessGoal): DayTemplate[] {
  if (level === 'iniciante') {
    return BEGINNER_BALANCED_SPLIT;
  }
  if (goal === 'emagrecer' || goal === 'condicionamento') {
    return CONDITIONING_FAT_LOSS_SPLIT;
  }
  return PUSH_PULL_LEGS_SPLIT;
}

const DIFFICULTY_RANK: Record<ExperienceLevel, number> = {
  iniciante: 1,
  intermediario: 2,
  avancado: 3,
};

export function isExerciseCompatibleWithEquipment(
  exercise: Exercise,
  userEquipments: EquipmentType[]
): boolean {
  if (exercise.equipments.length === 0 || exercise.equipments.includes('nenhum')) {
    return true;
  }
  return exercise.equipments.some((eq) => userEquipments.includes(eq));
}

function getSetsForExercise(
  level: ExperienceLevel,
  goal: FitnessGoal,
  intensity: IntensityLevel,
  defaultRestSec: number
): { sets: number; restSec: number; repMultiplier: number } {
  let baseSets = level === 'iniciante' ? 2 : level === 'intermediario' ? 3 : 4;
  if (intensity === 'leve') {
    baseSets = Math.max(2, baseSets - 1);
  }

  let restSec = defaultRestSec;
  let repMultiplier = 1;

  if (goal === 'ganhar_massa') {
    restSec = Math.max(defaultRestSec, 60);
    repMultiplier = 1;
  } else if (goal === 'emagrecer' || goal === 'condicionamento') {
    restSec = Math.min(defaultRestSec, 45);
    repMultiplier = 1.15;
  }

  return { sets: baseSets, restSec, repMultiplier };
}

function estimateExerciseMinutes(planned: PlannedExercise): number {
  const activeSecPerSet = planned.isTimeBased ? planned.durationSec : Math.max(25, planned.reps * 3);
  const totalSec = planned.sets * (activeSecPerSet + planned.restSec);
  return totalSec / 60;
}

function pickExercisesForDay(
  template: DayTemplate,
  profile: UserProfile,
  weekNumber: number,
  defaultRestSec: number,
  usedThisWeekIds: Set<string>
): PlannedExercise[] {
  const userRank = DIFFICULTY_RANK[profile.level];
  const timeBudgetMin = Math.max(15, profile.timePerWorkoutMin || 30);
  const maxAllowedMin = timeBudgetMin * 1.1;

  const { sets, restSec, repMultiplier } = getSetsForExercise(
    profile.level,
    profile.goal,
    template.intensity,
    defaultRestSec
  );

  // Progression bonus based on weekNumber (capped reasonably)
  const progressionSteps = Math.min(4, Math.floor(Math.max(0, weekNumber - 1) / 2));

  const selected: PlannedExercise[] = [];
  const selectedIds = new Set<string>();
  let accumulatedMin = 0;

  // Target exercises per muscle group: try 2 per primary group if time allows, at least 1
  const desiredTotal = Math.max(3, Math.min(8, Math.round(timeBudgetMin / 6)));

  const buildCandidatePool = (muscle: MuscleGroup): Exercise[] => {
    const compatible = EXERCISES.filter(
      (ex) =>
        ex.primaryMuscle === muscle &&
        isExerciseCompatibleWithEquipment(ex, profile.equipments) &&
        DIFFICULTY_RANK[ex.difficulty] <= userRank + (profile.level === 'iniciante' ? 0 : 1)
    );

    // Fallback to bodyweight if strict filter yielded nothing
    const pool =
      compatible.length > 0
        ? compatible
        : EXERCISES.filter(
            (ex) => ex.primaryMuscle === muscle && ex.equipments.includes('nenhum')
          );

    // Sort: prefer unused this week, then prefer matching user's equipment (if they have equipment), then rotate by weekNumber
    const hasCustomEquipment = profile.equipments.some((e) => e !== 'nenhum');
    const sorted = [...pool].sort((a, b) => {
      const aUsed = usedThisWeekIds.has(a.id) ? 1 : 0;
      const bUsed = usedThisWeekIds.has(b.id) ? 1 : 0;
      if (aUsed !== bUsed) return aUsed - bUsed;

      if (hasCustomEquipment) {
        const aUsesEq = a.equipments.some((e) => e !== 'nenhum' && profile.equipments.includes(e))
          ? 0
          : 1;
        const bUsesEq = b.equipments.some((e) => e !== 'nenhum' && profile.equipments.includes(e))
          ? 0
          : 1;
        if (aUsesEq !== bUsesEq) return aUsesEq - bUsesEq;
      }

      return 0;
    });

    if (sorted.length > 1) {
      const shift = (weekNumber - 1 + template.dayOfWeek) % sorted.length;
      return [...sorted.slice(shift), ...sorted.slice(0, shift)];
    }
    return sorted;
  };

  // Round-robin through muscle groups so every target muscle group gets covered
  let round = 0;
  while (selected.length < desiredTotal && round < 4) {
    let addedInRound = false;

    for (const muscle of template.muscleGroups) {
      if (selected.length >= desiredTotal) break;

      const pool = buildCandidatePool(muscle);
      const candidate = pool.find((ex) => !selectedIds.has(ex.id));
      if (!candidate) continue;

      const planned: PlannedExercise = {
        exerciseId: candidate.id,
        sets,
        reps: candidate.isTimeBased
          ? 1
          : Math.round(candidate.defaultReps * repMultiplier) + progressionSteps,
        durationSec: candidate.isTimeBased
          ? candidate.defaultDurationSec + progressionSteps * 5
          : candidate.defaultDurationSec,
        isTimeBased: candidate.isTimeBased,
        restSec: Math.max(30, Math.min(restSec, candidate.recommendedRestSec)),
      };

      const exMin = estimateExerciseMinutes(planned);
      // Always allow at least 2 exercises; otherwise respect time ceiling
      if (selected.length >= 2 && accumulatedMin + exMin > maxAllowedMin) {
        continue;
      }

      selected.push(planned);
      selectedIds.add(candidate.id);
      usedThisWeekIds.add(candidate.id);
      accumulatedMin += exMin;
      addedInRound = true;
    }

    if (!addedInRound) break;
    round++;
  }

  return selected;
}

export function generateWeeklyPlan(
  profile: UserProfile,
  weekNumber: number = 1,
  defaultRestSec: number = 60
): WeeklyPlan {
  const split = selectSplit(profile.level, profile.goal);
  const usedThisWeekIds = new Set<string>();

  const days: DayPlan[] = [];

  // Sunday (0) is ALWAYS default rest
  days.push({
    dayOfWeek: 0,
    isRest: true,
    title: 'Descanso e Recuperação',
    muscleGroups: [],
    intensity: 'leve',
    estimatedMinutes: 0,
    exercises: [],
    source: 'rest',
  });

  for (const template of split) {
    const exercises = pickExercisesForDay(
      template,
      profile,
      weekNumber,
      defaultRestSec,
      usedThisWeekIds
    );
    const estimatedMinutes = Math.max(
      10,
      Math.round(exercises.reduce((sum, ex) => sum + estimateExerciseMinutes(ex), 0))
    );

    days.push({
      dayOfWeek: template.dayOfWeek,
      isRest: false,
      title: template.title,
      muscleGroups: template.muscleGroups,
      intensity: template.intensity,
      estimatedMinutes,
      exercises,
      source: 'app',
      presetDayOfWeek: template.dayOfWeek,
    });
  }

  return {
    id: `week-${weekNumber}-${Date.now()}`,
    weekNumber,
    generatedAt: new Date().toISOString(),
    days,
  };
}

export function findExerciseAlternatives(
  exerciseId: string,
  userEquipments: EquipmentType[]
): Exercise[] {
  const current = getExerciseById(exerciseId);
  if (!current) return [];

  const directIds = new Set(current.alternatives);
  const sameMuscle = EXERCISES.filter(
    (ex) =>
      ex.id !== exerciseId &&
      ex.primaryMuscle === current.primaryMuscle &&
      isExerciseCompatibleWithEquipment(ex, userEquipments)
  );

  // Put declared alternatives first, then other compatible exercises in the same muscle group
  return sameMuscle.sort((a, b) => {
    const aDirect = directIds.has(a.id) ? 0 : 1;
    const bDirect = directIds.has(b.id) ? 0 : 1;
    return aDirect - bDirect;
  });
}

export function recalculateDayEstimatedMinutes(exercises: PlannedExercise[]): number {
  if (exercises.length === 0) return 0;
  return Math.max(
    5,
    Math.round(exercises.reduce((sum, ex) => sum + estimateExerciseMinutes(ex), 0))
  );
}
