import { AccessibilityInfo } from 'react-native';

const FEMININE_STARTS =
  /^(flexão|prancha|elevação|remada|puxada|corrida|ponte|corda|rosca|extensão|abdução|adução|panturrilha|passada|barra)/i;

function participle(name: string, fem: string, masc: string): string {
  return FEMININE_STARTS.test(name.trim()) ? fem : masc;
}

export const a11yAnnounce = {
  reorder: (name: string, newIndexZeroBased: number, total: number) =>
    AccessibilityInfo.announceForAccessibility(
      `${name} ${participle(name, 'movida', 'movido')} para posição ${newIndexZeroBased + 1} de ${total}.`
    ),

  addExercises: (count: number, newTotal: number) =>
    AccessibilityInfo.announceForAccessibility(
      count === 1
        ? `1 exercício adicionado ao treino. Total: ${newTotal} ${newTotal === 1 ? 'exercício' : 'exercícios'}.`
        : `${count} exercícios adicionados ao treino. Total: ${newTotal} exercícios.`
    ),

  removeExercise: (name: string, remaining: number) =>
    AccessibilityInfo.announceForAccessibility(
      `${name} ${participle(name, 'removida', 'removido')} do treino. ${
        remaining === 0
          ? 'Nenhum exercício restante.'
          : `Restam ${remaining} ${remaining === 1 ? 'exercício' : 'exercícios'}.`
      }`
    ),

  stepperChange: (label: string, value: number, unit?: string) =>
    AccessibilityInfo.announceForAccessibility(
      `${label}: ${value}${unit ? ` ${unit}` : ''}`
    ),

  modeToggle: (exerciseName: string, isTimeBased: boolean) =>
    AccessibilityInfo.announceForAccessibility(
      isTimeBased
        ? `Meta de ${exerciseName} alterada para tempo em segundos.`
        : `Meta de ${exerciseName} alterada para repetições.`
    ),

  assignWeekday: (weekdayName: string, workoutName: string, kind: 'custom' | 'app' | 'rest') => {
    const isMasculineDay = /^(domingo|sábado)/i.test(weekdayName.trim());
    const defWord = isMasculineDay ? 'definido' : 'definida';
    const updWord = isMasculineDay ? 'atualizado' : 'atualizada';
    AccessibilityInfo.announceForAccessibility(
      kind === 'rest'
        ? `${weekdayName} ${defWord} como dia de descanso.`
        : `${weekdayName} ${updWord} para ${workoutName}, treino ${kind === 'custom' ? 'personalizado' : 'do app'}.`
    );
  },

  validationError: (message: string) =>
    AccessibilityInfo.announceForAccessibility(`Atenção: ${message}`),
};
