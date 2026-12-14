import type { LibraryWork } from './types';
import { formatLibraryDate } from './view';

/** From this year on the long timeline splits into months; earlier years get one cell each. */
export const FINE_FROM_YEAR = 2025;

export interface CalendarDate {
  year: number;
  /** 1–12, absent when only the year was recorded. */
  month?: number;
  /** Absent when only the year or month was recorded. */
  day?: number;
  /** The date as recorded, YYYY, YYYY-MM or YYYY-MM-DD. */
  text: string;
}

export interface DatedWork {
  work: LibraryWork;
  date: CalendarDate;
}

export interface LongTimelineCell {
  /** Stable anchor, e.g. `2013` or `2025-03`; `2025-x` holds works of a fine year with no recorded month. */
  key: string;
  year: number;
  month?: number;
  /** True for the cell of a fine year whose works carry only the year. */
  unknownMonth?: boolean;
  works: DatedWork[];
}

export interface YearSection {
  /** Absent for the works of this year with no recorded month. */
  month?: number;
  works: DatedWork[];
}

export interface YearTimeline {
  year: number;
  count: number;
  sections: YearSection[];
}

/** The experience date as a calendar date in the site timezone, keeping the precision it was recorded with. */
export function experienceDate(work: LibraryWork, timeZone: string): CalendarDate | undefined {
  if (!work.experiencedAt) return undefined;
  const text = formatLibraryDate(work.experiencedAt, 'zh', timeZone);
  const match = text.match(/^(\d{4})(?:-(\d{2})(?:-(\d{2}))?)?$/);
  if (!match) return undefined;
  const [, year, month, day] = match;
  return {
    year: Number(year),
    ...(month ? { month: Number(month) } : {}),
    ...(day ? { day: Number(day) } : {}),
    text,
  };
}

export function datedWorks(works: LibraryWork[], timeZone: string): DatedWork[] {
  return works
    .map((work) => ({ work, date: experienceDate(work, timeZone) }))
    .filter((entry): entry is DatedWork => Boolean(entry.date))
    .sort(compareDated);
}

/** Chronological; within the same period, works with a coarser date come first, then by title. */
export function compareDated(a: DatedWork, b: DatedWork): number {
  return (
    a.date.year - b.date.year ||
    (a.date.month ?? 0) - (b.date.month ?? 0) ||
    (a.date.day ?? 0) - (b.date.day ?? 0) ||
    a.work.title.localeCompare(b.work.title, 'zh-Hans-CN') ||
    a.work.slug.localeCompare(b.work.slug)
  );
}

/** One continuous timeline, oldest first: a cell per year before FINE_FROM_YEAR, a cell per month from then on. */
export function longTimeline(entries: DatedWork[], fineFrom = FINE_FROM_YEAR): LongTimelineCell[] {
  const cells = new Map<string, LongTimelineCell>();
  for (const entry of [...entries].sort(compareDated)) {
    const { year, month } = entry.date;
    const fine = year >= fineFrom;
    const key = !fine ? String(year) : month ? `${year}-${String(month).padStart(2, '0')}` : `${year}-x`;
    let cell = cells.get(key);
    if (!cell) {
      cell = { key, year, ...(fine && month ? { month } : {}), ...(fine && !month ? { unknownMonth: true } : {}), works: [] };
      cells.set(key, cell);
    }
    cell.works.push(entry);
  }
  // Sorting the entries first already orders the cells: a month-less fine year sorts before its months.
  return [...cells.values()];
}

/** Years that have at least one work, oldest first, with their counts. */
export function timelineYears(entries: DatedWork[]): { year: number; count: number }[] {
  const counts = new Map<number, number>();
  for (const { date } of entries) counts.set(date.year, (counts.get(date.year) ?? 0) + 1);
  return [...counts.entries()].sort(([a], [b]) => a - b).map(([year, count]) => ({ year, count }));
}

/** One year: a section per recorded month, and one section for works recorded only by year. */
export function yearTimeline(entries: DatedWork[], year: number): YearTimeline {
  const inYear = entries.filter((entry) => entry.date.year === year).sort(compareDated);
  const sections = new Map<number | 'none', YearSection>();
  for (const entry of inYear) {
    const key = entry.date.month ?? 'none';
    let section = sections.get(key);
    if (!section) {
      section = entry.date.month ? { month: entry.date.month, works: [] } : { works: [] };
      sections.set(key, section);
    }
    section.works.push(entry);
  }
  return { year, count: inYear.length, sections: [...sections.values()] };
}

/** Day label for a work inside its month section, e.g. `11月19日`; empty when no day was recorded. */
export function dayLabel(date: CalendarDate): string {
  return date.month && date.day ? `${date.month}月${date.day}日` : '';
}
