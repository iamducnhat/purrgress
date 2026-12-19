import assert from 'node:assert/strict'
import test from 'node:test'
import { makePeriods, periodForDate, todayInZone } from '../lib/schedule.ts'

const dates = (periods) => periods.map(({ startDate, endDate }) => [startDate, endDate])
const coveredDays = (periods) =>
  periods.reduce(
    (total, period) =>
      total +
      (Date.parse(`${period.endDate}T00:00:00Z`) - Date.parse(`${period.startDate}T00:00:00Z`)) /
        86_400_000 +
      1,
    0,
  )

test('creates seven-day weeks and keeps generated ids when labels change', () => {
  const periods = makePeriods({
    startDate: '2027-01-06',
    endDate: '2027-01-20',
    cadence: 'week',
    labels: ['Chuẩn bị', 'Làm', 'Chốt'],
  })
  assert.deepEqual(dates(periods), [
    ['2027-01-06', '2027-01-12'],
    ['2027-01-13', '2027-01-19'],
    ['2027-01-20', '2027-01-20'],
  ])
  assert.deepEqual(
    periods.map((period) => period.id),
    ['p1', 'p2', 'p3'],
  )
  assert.deepEqual(
    periods.map((period) => period.label),
    ['Chuẩn bị', 'Làm', 'Chốt'],
  )
})

test('aligns the first week to Sunday and then uses Monday weeks', () => {
  const periods = makePeriods({
    startDate: '2025-01-01',
    endDate: '2025-01-20',
    cadence: 'week',
    alignMonday: true,
  })
  assert.deepEqual(dates(periods), [
    ['2025-01-01', '2025-01-05'],
    ['2025-01-06', '2025-01-12'],
    ['2025-01-13', '2025-01-19'],
    ['2025-01-20', '2025-01-20'],
  ])
})

test('creates default and custom-length sprints', () => {
  const defaultSprints = makePeriods({
    startDate: '2027-01-01',
    endDate: '2027-01-31',
    cadence: 'sprint',
  })
  const customSprints = makePeriods({
    startDate: '2027-01-01',
    endDate: '2027-01-31',
    cadence: 'sprint',
    sprintDays: 10,
  })
  assert.deepEqual(dates(defaultSprints), [
    ['2027-01-01', '2027-01-14'],
    ['2027-01-15', '2027-01-28'],
    ['2027-01-29', '2027-01-31'],
  ])
  assert.deepEqual(dates(customSprints), [
    ['2027-01-01', '2027-01-10'],
    ['2027-01-11', '2027-01-20'],
    ['2027-01-21', '2027-01-30'],
    ['2027-01-31', '2027-01-31'],
  ])
})

test('uses calendar month boundaries, including leap day and partial months', () => {
  const periods = makePeriods({
    startDate: '2024-02-27',
    endDate: '2024-04-02',
    cadence: 'month',
    language: 'en',
  })
  assert.deepEqual(dates(periods), [
    ['2024-02-27', '2024-02-29'],
    ['2024-03-01', '2024-03-31'],
    ['2024-04-01', '2024-04-02'],
  ])
  assert.deepEqual(
    periods.map((period) => period.label),
    ['Month 1', 'Month 2', 'Month 3'],
  )
})

test('splits phase days evenly, puts remainder in early phases, and covers one or thirteen phases', () => {
  const thirteen = makePeriods({
    startDate: '2027-01-01',
    endDate: '2027-01-31',
    cadence: 'phase',
    count: 13,
  })
  const one = makePeriods({ startDate: '2027-02-14', endDate: '2027-02-14', cadence: 'phase', count: 1 })
  assert.deepEqual(
    thirteen.slice(0, 5).map((period) => period.endDate),
    ['2027-01-03', '2027-01-06', '2027-01-09', '2027-01-12', '2027-01-15'],
  )
  assert.equal(coveredDays(thirteen), 31)
  assert.equal(thirteen[0].startDate, '2027-01-01')
  assert.equal(thirteen.at(-1).endDate, '2027-01-31')
  assert.deepEqual(dates(one), [['2027-02-14', '2027-02-14']])
})

test('keeps custom ids and allows calendar gaps', () => {
  const periods = makePeriods({
    startDate: '2027-01-01',
    endDate: '2027-01-31',
    cadence: 'custom',
    custom: [
      { id: 'research', label: 'Nghiên cứu', startDate: '2027-01-01', endDate: '2027-01-05' },
      { id: 'launch', label: 'Ra mắt', startDate: '2027-01-10', endDate: '2027-01-12' },
    ],
  })
  assert.deepEqual(periods, [
    { id: 'research', label: 'Nghiên cứu', startDate: '2027-01-01', endDate: '2027-01-05' },
    { id: 'launch', label: 'Ra mắt', startDate: '2027-01-10', endDate: '2027-01-12' },
  ])
})

test('rejects invalid dates, overlaps, out-of-range custom periods, and impossible counts', () => {
  assert.throws(
    () => makePeriods({ startDate: '2027-02-29', endDate: '2027-03-01', cadence: 'week' }),
    /ngày lịch hợp lệ/,
  )
  assert.throws(
    () => makePeriods({ startDate: '2027-01-01', endDate: '2027-01-31', cadence: 'phase', count: 201 }),
    /1 đến 200/,
  )
  assert.throws(
    () => makePeriods({ startDate: '2027-01-01', endDate: '2027-01-03', cadence: 'phase', count: 4 }),
    /lớn hơn số ngày/,
  )
  assert.throws(
    () =>
      makePeriods({
        startDate: '2027-01-01',
        endDate: '2027-01-31',
        cadence: 'custom',
        custom: [
          { id: 'p-a', label: 'A', startDate: '2027-01-01', endDate: '2027-01-10' },
          { id: 'p-b', label: 'B', startDate: '2027-01-10', endDate: '2027-01-15' },
        ],
      }),
    /sau ngày kết thúc/,
  )
  assert.throws(
    () =>
      makePeriods({
        startDate: '2027-01-01',
        endDate: '2027-01-31',
        cadence: 'custom',
        custom: [{ id: 'p-a', label: 'A', startDate: '2026-12-31', endDate: '2027-01-02' }],
      }),
    /nằm trong khoảng dự án/,
  )
})

test('calculates a local calendar date in an IANA timezone', () => {
  const now = new Date('2027-01-01T17:00:00Z')
  assert.equal(todayInZone('Asia/Ho_Chi_Minh', now), '2027-01-02')
  assert.equal(todayInZone('America/New_York', now), '2027-01-01')
  assert.throws(() => todayInZone('Not/AZone', now), /timeZone không hợp lệ/)
})

test('chooses containing, nearest, first, and last periods with previous tie-break', () => {
  const periods = [
    { id: 'p1', label: 'Một', startDate: '2027-01-01', endDate: '2027-01-03' },
    { id: 'p2', label: 'Hai', startDate: '2027-01-07', endDate: '2027-01-09' },
  ]
  assert.deepEqual(periodForDate(periods, '2027-01-02'), { periodId: 'p1', outside: false })
  assert.deepEqual(periodForDate(periods, '2027-01-05'), { periodId: 'p1', outside: true })
  assert.deepEqual(periodForDate(periods, '2027-01-06'), { periodId: 'p2', outside: true })
  assert.deepEqual(periodForDate(periods, '2026-12-20'), { periodId: 'p1', outside: true })
  assert.deepEqual(periodForDate(periods, '2027-01-20'), { periodId: 'p2', outside: true })
})
