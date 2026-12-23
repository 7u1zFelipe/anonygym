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

/** Heading for the home screen: the weekday, then the date and where today stands. */
export function getTodayHeadingPT(
  date: Date = new Date(),
  isCompletedToday: boolean = false,
  isRestDay: boolean = false
): { title: string; subtitle: string } {
  const day = `${date.getDate()} de ${getMonthNamePT(date.getMonth()).toLowerCase()}`;
  const status = isCompletedToday ? ', treino feito' : isRestDay ? ', dia de descanso' : '';
  return { title: getWeekdayNamePT(date.getDay()), subtitle: `${day}${status}` };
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
