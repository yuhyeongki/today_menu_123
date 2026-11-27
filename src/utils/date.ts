const KOREAN_WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토'] as const;

export function getKstTodayYmd(): string {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Seoul',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  return formatter.format(new Date()).replace(/-/g, '');
}

export function parseYmd(ymd: string): Date {
  const year = Number(ymd.slice(0, 4));
  const month = Number(ymd.slice(4, 6)) - 1;
  const day = Number(ymd.slice(6, 8));
  return new Date(Date.UTC(year, month, day));
}

export function formatDateToYmd(date: Date): string {
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, '0');
  const day = String(date.getUTCDate()).padStart(2, '0');
  return `${year}${month}${day}`;
}

export function addDaysYmd(ymd: string, offsetDays: number): string {
  const date = parseYmd(ymd);
  date.setUTCDate(date.getUTCDate() + offsetDays);
  return formatDateToYmd(date);
}

export function getWeekdayIndex(ymd: string): number {
  return parseYmd(ymd).getUTCDay();
}

export function getWeekdayLabel(ymd: string): string {
  return KOREAN_WEEKDAYS[getWeekdayIndex(ymd)];
}

export function formatKoreanFullDate(ymd: string): string {
  const year = Number(ymd.slice(0, 4));
  const month = Number(ymd.slice(4, 6));
  const day = Number(ymd.slice(6, 8));
  const weekday = getWeekdayLabel(ymd);
  return `${year}년 ${month}월 ${day}일 (${weekday})`;
}

export function formatShortDate(ymd: string): string {
  const month = Number(ymd.slice(4, 6));
  const day = Number(ymd.slice(6, 8));
  return `${month}/${day}`;
}

export function getRelativeDayLabel(targetYmd: string, todayYmd: string): string | null {
  if (targetYmd === todayYmd) return '오늘';
  if (targetYmd === addDaysYmd(todayYmd, 1)) return '내일';
  if (targetYmd === addDaysYmd(todayYmd, 2)) return '모레';
  if (targetYmd === addDaysYmd(todayYmd, -1)) return '어제';
  return null;
}

export function getDayNumber(ymd: string): number {
  return Number(ymd.slice(6, 8));
}

export function getSevenDayWindow(centerYmd: string): string[] {
  const days: string[] = [];
  for (let i = -2; i <= 4; i += 1) {
    days.push(addDaysYmd(centerYmd, i));
  }
  return days;
}
