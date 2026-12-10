const WEEKDAY_NAMES_PT = [
  'Domingo',
  'Segunda-feira',
  'Terça-feira',
  'Quarta-feira',
  'Quinta-feira',
  'Sexta-feira',
  'Sábado',
];

const WEEKDAY_SHORT_PT = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

const MONTH_NAMES_PT = [
  'Janeiro',
  'Fevereiro',
  'Março',
  'Abril',
  'Maio',
  'Junho',
  'Julho',
  'Agosto',
  'Setembro',
  'Outubro',
  'Novembro',
  'Dezembro',
];

/**
 * Returns local YYYY-MM-DD string without UTC timezone drift.
 */
export function toLocalDateKey(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function parseLocalDateKey(dateKey: string): Date {
  const [y, m, d] = dateKey.split('-').map(Number);
  return new Date(y, m - 1, d, 12, 0, 0, 0);
}

export function addDaysToDateKey(dateKey: string, days: number): string {
  const date = parseLocalDateKey(dateKey);
  date.setDate(date.getDate() + days);
  return toLocalDateKey(date);
}

export function getWeekdayNamePT(dayOfWeek: number): string {
  return WEEKDAY_NAMES_PT[dayOfWeek] ?? 'Dia';
}

export function getWeekdayShortPT(dayOfWeek: number): string {
  return WEEKDAY_SHORT_PT[dayOfWeek] ?? '';
}

export function getMonthNamePT(monthIndex: number): string {
  return MONTH_NAMES_PT[monthIndex] ?? '';
}

export function formatReadableDatePT(date: Date = new Date()): string {
  const weekday = getWeekdayNamePT(date.getDay());
  const day = date.getDate();
  const month = getMonthNamePT(date.getMonth()).toLowerCase();
  return `${weekday}, ${day} de ${month}`;
}

export function formatShortDatePT(dateKey: string): string {
  const [, m, d] = dateKey.split('-');
  return `${d}/${m}`;
}

export function getGreetingPT(
  date: Date = new Date(),
  isCompletedToday: boolean = false,
  isRestDay: boolean = false
): { title: string; subtitle: string } {
  if (isRestDay && !isCompletedToday) {
    return {
      title:
        date.getDay() === 0
          ? 'Domingo é dia de descanso'
          : 'Hoje é dia de descanso',
      subtitle:
        'Seu corpo constrói força na recuperação. Aproveite para descansar.',
    };
  }

  const hour = date.getHours();

  if (hour >= 5 && hour < 12) {
    return {
      title: 'Bom dia! Bora treinar?',
      subtitle: isCompletedToday
        ? 'Treino de hoje concluído. Bom descanso!'
        : 'Seu treino de hoje está pronto.',
    };
  }

  if (hour >= 12 && hour < 18) {
    return {
      title: 'Boa tarde! Tudo pronto?',
      subtitle: isCompletedToday
        ? 'Meta de hoje cumprida. Excelente trabalho!'
        : 'Falta pouco para bater a meta de hoje.',
    };
  }

  if (hour >= 18) {
    return {
      title: 'Boa noite! Hora do treino',
      subtitle: isCompletedToday
        ? 'Treino finalizado. Agora é recuperar.'
        : 'Último gás do dia — vamos nessa.',
    };
  }

  return {
    title: 'Treino na madrugada?',
    subtitle: isCompletedToday
      ? 'Treino concluído. Hora de descansar.'
      : 'Modo foco ativado. Vamos no seu ritmo.',
  };
}

/**
 * Returns the Monday dateKey of the week containing `date`.
 */
export function getWeekStartDateKey(date: Date = new Date()): string {
  const day = date.getDay(); // 0 = Sun, 1 = Mon ... 6 = Sat
  const diffToMonday = day === 0 ? -6 : 1 - day;
  const copy = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  copy.setDate(copy.getDate() + diffToMonday);
  return toLocalDateKey(copy);
}

export function formatDurationReadable(totalSec: number): string {
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  if (mins === 0) return `${secs}s`;
  if (secs === 0) return `${mins} min`;
  return `${mins} min ${secs}s`;
}
