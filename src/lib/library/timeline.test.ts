import assert from 'node:assert/strict';
import test from 'node:test';
import { datedWorks, dayLabel, experienceDate, longTimeline, timelineYears, yearTimeline } from './timeline';
import type { LibraryWork } from './types';

const TZ = 'Asia/Shanghai';
const work = (slug: string, experiencedAt?: string): LibraryWork => ({
  id: slug,
  slug,
  title: slug,
  type: 'game',
  articles: [],
  ...(experiencedAt ? { experiencedAt } : {}),
});

test('experience dates keep the precision they were recorded with', () => {
  assert.deepEqual(experienceDate(work('a', '2013'), TZ), { year: 2013, text: '2013' });
  assert.deepEqual(experienceDate(work('b', '2025-03'), TZ), { year: 2025, month: 3, text: '2025-03' });
  assert.deepEqual(experienceDate(work('c', '2026-11-19'), TZ), { year: 2026, month: 11, day: 19, text: '2026-11-19' });
  assert.equal(experienceDate(work('none'), TZ), undefined);
});

test('timestamps land on the calendar day of the site timezone', () => {
  // 20:30 UTC on Dec 31 is already Jan 1 in Shanghai.
  assert.deepEqual(experienceDate(work('late', '2024-12-31T20:30:00.000Z'), TZ), {
    year: 2025,
    month: 1,
    day: 1,
    text: '2025-01-01',
  });
});

test('works without a date stay off the timeline', () => {
  assert.deepEqual(
    datedWorks([work('x'), work('y', '2020')], TZ).map((entry) => entry.work.slug),
    ['y'],
  );
});

test('the long timeline uses one cell per year before 2025 and one per month from 2025', () => {
  const entries = datedWorks(
    [
      work('old-day', '2014-05-02'),
      work('old-year', '2014'),
      work('older', '2008'),
      work('fine-year-only', '2025'),
      work('fine-march', '2025-03-08'),
      work('fine-march-month', '2025-03'),
      work('fine-jan', '2025-01-20'),
      work('latest', '2026-12-01'),
    ],
    TZ,
  );
  const cells = longTimeline(entries);
  assert.deepEqual(
    cells.map((cell) => cell.key),
    ['2008', '2014', '2025-x', '2025-01', '2025-03', '2026-12'],
  );
  // Inside a coarse year, the year-only record comes before the dated one.
  assert.deepEqual(
    cells[1].works.map((entry) => entry.work.slug),
    ['old-year', 'old-day'],
  );
  assert.equal(cells[2].unknownMonth, true);
  assert.equal(cells[1].month, undefined);
  assert.equal(cells[4].month, 3);
  assert.deepEqual(
    cells[4].works.map((entry) => entry.work.slug),
    ['fine-march-month', 'fine-march'],
  );
});

test('the cutoff year can move', () => {
  const entries = datedWorks([work('a', '2024-02-01'), work('b', '2024-05-01')], TZ);
  assert.deepEqual(
    longTimeline(entries, 2024).map((cell) => cell.key),
    ['2024-02', '2024-05'],
  );
  assert.deepEqual(
    longTimeline(entries, 2025).map((cell) => cell.key),
    ['2024'],
  );
});

test('a year groups works by month, with year-only works in their own section first', () => {
  const entries = datedWorks(
    [
      work('dec', '2023-12-24'),
      work('unknown', '2023'),
      work('feb', '2023-02-03'),
      work('feb2', '2023-02'),
      work('other', '2022'),
    ],
    TZ,
  );
  const year = yearTimeline(entries, 2023);
  assert.equal(year.count, 4);
  assert.deepEqual(
    year.sections.map((section) => [section.month, section.works.map((entry) => entry.work.slug)]),
    [
      [undefined, ['unknown']],
      [2, ['feb2', 'feb']],
      [12, ['dec']],
    ],
  );
  assert.equal(yearTimeline(entries, 1999).count, 0);
});

test('years are listed oldest first with their counts', () => {
  const entries = datedWorks([work('a', '2024'), work('b', '2020-01-01'), work('c', '2024-06')], TZ);
  assert.deepEqual(timelineYears(entries), [
    { year: 2020, count: 1 },
    { year: 2024, count: 2 },
  ]);
});

test('cards inside a month section only label recorded days', () => {
  assert.equal(dayLabel({ year: 2026, month: 11, day: 19, text: '' }), '11月19日');
  assert.equal(dayLabel({ year: 2026, month: 3, text: '' }), '');
  assert.equal(dayLabel({ year: 2026, text: '' }), '');
});
