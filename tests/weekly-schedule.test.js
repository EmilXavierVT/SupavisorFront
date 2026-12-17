import test from 'node:test'
import assert from 'node:assert/strict'
import { weeklySchedule, moveWeek } from '../src/services/weeklySchedule.js'

const week = new Date(2026, 11, 17, 12)
const shift = (id, fields = {}) => ({ id, assignedEmployeeId: 2, startTime: '2026-12-17T13:00:00', estimatedMinutes: 120, isActive: true, ...fields })

test('only personal responsible and delegated shifts contribute, without duplicate rows', () => {
  const own = shift(1)
  const result = weeklySchedule([own, own, shift(2, { assignedEmployeeId: 3 }), shift(3, { assignedEmployeeId: null }), shift(4, { isActive: false }), shift(5, { state: 'CANCELLED' }), shift(6, { assignedEmployeeId: 3, assignedEmployees: [{ employeeId: 2 }] })], 2, week)
  assert.equal(result.hours, 4)
  assert.equal(result.unscheduledDays, 6)
})

test('clips overnight shifts to the week and does not book the day after a midnight ending', () => {
  const result = weeklySchedule([
    shift(1, { startTime: '2026-12-13T23:00:00', estimatedEndTime: '2026-12-14T02:00:00' }),
    shift(2, { startTime: '2026-12-19T22:00:00', estimatedEndTime: '2026-12-20T00:00:00' }),
    shift(3, { startTime: '2026-12-20T23:00:00', estimatedEndTime: '2026-12-21T02:00:00' }),
  ], 2, week)
  assert.equal(result.hours, 5)
  assert.equal(result.unscheduledDays, 4)
  assert.equal(result.days[0].minutes, 120)
  assert.equal(result.days[6].minutes, 60)
})

test('unknown durations mark the employee as booked without inventing hours', () => {
  const result = weeklySchedule([shift(1, { estimatedMinutes: null }), shift(2, { startTime: 'invalid' })], 2, week)
  assert.equal(result.hours, 0)
  assert.equal(result.missingDurations, 1)
  assert.equal(result.unscheduledDays, 6)
})

test('week navigation handles month and year boundaries', () => {
  const start = moveWeek(new Date(2026, 11, 31), 1)
  assert.equal(start.getFullYear(), 2027)
  assert.equal(start.getMonth(), 0)
  assert.equal(start.getDate(), 4)
})
