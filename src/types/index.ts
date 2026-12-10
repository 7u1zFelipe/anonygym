export type ThemeMode = 'dark' | 'light';

export type ExperienceLevel = 'iniciante' | 'intermediario' | 'avancado';

export type FitnessGoal =
  | 'ganhar_massa'
  | 'emagrecer'
  | 'condicionamento'
  | 'manter_forma';

export type EquipmentType =
  | 'nenhum'
  | 'halteres'
  | 'elasticos'
  | 'barra'
  | 'outros';

export type SexOption = 'masculino' | 'feminino' | 'outro' | null;

export type MuscleGroup =
  | 'Peito'
  | 'Ombros'
  | 'Tríceps'
  | 'Costas'
  | 'Bíceps'
  | 'Pernas'
  | 'Glúteos'
  | 'Abdômen'
  | 'Condicionamento';

export type IntensityLevel = 'alta' | 'moderada' | 'leve';

export type WorkoutSource = 'app' | 'custom' | 'rest';

export interface UserProfile {
  age: number;
  weightKg: number;
  heightCm: number;
  sex: SexOption;
  level: ExperienceLevel;
  goal: FitnessGoal;
  timePerWorkoutMin: number; // e.g., 20, 30, 45, 60
  equipments: EquipmentType[];
  onboardingCompleted: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface Exercise {
  id: string;
  name: string;
  primaryMuscle: MuscleGroup;
  secondaryMuscles: MuscleGroup[];
  difficulty: ExperienceLevel;
  equipments: EquipmentType[]; // empty or ['nenhum'] means bodyweight
  alternatives: string[]; // IDs of no-equipment / equivalent alternatives
  instructions: string[];
  illustrationKey: string;
  isTimeBased: boolean;
  defaultReps: number;
  defaultDurationSec: number;
  recommendedRestSec: number;
}

export interface PlannedExercise {
  exerciseId: string;
  sets: number;
  reps: number;
  durationSec: number;
  isTimeBased: boolean;
  restSec: number;
  replacedFromId?: string;
}

export interface DayPlan {
  dayOfWeek: number; // 0 = Domingo, 1 = Segunda ... 6 = Sábado
  isRest: boolean;
  title: string;
  muscleGroups: MuscleGroup[];
  intensity: IntensityLevel;
  estimatedMinutes: number;
  exercises: PlannedExercise[];
  source?: WorkoutSource;
  customWorkoutId?: string;
  presetDayOfWeek?: number;
}

export interface CustomWorkout {
  id: string;
  name: string;
  exercises: PlannedExercise[];
  muscleGroups: MuscleGroup[];
  estimatedMinutes: number;
  createdAt: string;
  updatedAt: string;
}

export interface WeeklyPlan {
  id: string;
  weekNumber: number;
  generatedAt: string;
  days: DayPlan[]; // Always length 7 (0..6)
}

export interface ExerciseExecutionSnapshot {
  exerciseId: string;
  exerciseName: string;
  primaryMuscle: MuscleGroup;
  setsTotal: number;
  setsCompleted: number;
  reps: number;
  durationSec: number;
  isTimeBased: boolean;
  completedSetIndices: number[];
}

export interface WorkoutHistoryEntry {
  id: string;
  dateKey: string; // YYYY-MM-DD local
  dayOfWeek: number;
  title: string;
  muscleGroups: MuscleGroup[];
  durationSec: number;
  status: 'completed' | 'partial';
  effortRating?: 'facil' | 'moderado' | 'intenso';
  exercises: ExerciseExecutionSnapshot[];
  completedAt: string;
}

export interface ActiveWorkoutSession {
  dateKey: string;
  dayOfWeek: number;
  title: string;
  muscleGroups: MuscleGroup[];
  startedAtMs: number;
  currentExerciseIndex: number;
  exercises: PlannedExercise[];
  completedSetsByExercise: Record<number, number[]>;
  sourceCustomWorkoutId?: string;
  isAdHocCustom?: boolean;
}

export interface RestTimerState {
  status: 'idle' | 'running' | 'paused' | 'finished';
  defaultDurationSec: number;
  targetDurationSec: number;
  restEndAtMs: number | null;
  pausedRemainingSec: number | null;
  notificationId: string | null;
  exerciseName?: string;
}

export interface WeightEntry {
  id: string;
  dateKey: string; // YYYY-MM-DD local
  weightKg: number;
  recordedAt: string;
}

export interface AppSettings {
  theme: ThemeMode;
  defaultRestSec: number;
  soundEnabled: boolean;
  uiSoundsEnabled: boolean;
  hapticsEnabled: boolean;
  notificationsEnabled: boolean;
}

export type CalendarDayStatus = 'completed' | 'rest' | 'missed' | 'future';
