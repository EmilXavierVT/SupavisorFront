export function startOfWeek(value = new Date()) {
  const date = new Date(value)
  date.setHours(0, 0, 0, 0)
  date.setDate(date.getDate() - ((date.getDay() + 6) % 7))
  return date
}

export function moveWeek(value, offset) {
  const date = startOfWeek(value)
  date.setDate(date.getDate() + offset * 7)
  return date
}

export function assignedTo(assignment, employeeId) {
  if (employeeId == null) return false
  if (String(assignment.assignedEmployeeId) === String(employeeId)) return true
  return (assignment.assignedEmployees || []).some((employee) => String(employee.employeeId) === String(employeeId))
}

export function weeklySchedule(assignments, employeeId, reference = new Date()) {
  const start = startOfWeek(reference)
  const days = Array.from({ length: 7 }, (_, index) => {
    const date = new Date(start)
    date.setDate(date.getDate() + index)
    const end = new Date(date)
    end.setDate(end.getDate() + 1)
    return { date, end, minutes: 0, shifts: 0 }
  })
  let missingDurations = 0
  const seen = new Set()
  for (const assignment of assignments) {
    if (!assignedTo(assignment, employeeId) || assignment.isActive === false || ['CANCELLED', 'CANCELED'].includes(assignment.state)) continue
    if (assignment.id != null && seen.has(String(assignment.id))) continue
    if (assignment.id != null) seen.add(String(assignment.id))
    if (!assignment.startTime) continue
    const shiftStart = new Date(assignment.startTime)
    if (!Number.isFinite(shiftStart.getTime())) continue
    const explicitEnd = assignment.estimatedEndTime ? new Date(assignment.estimatedEndTime) : null
    const duration = Number(assignment.estimatedMinutes)
    let shiftEnd = explicitEnd && explicitEnd > shiftStart ? explicitEnd : null
    if (!shiftEnd && Number.isFinite(duration) && duration > 0) shiftEnd = new Date(shiftStart.getTime() + duration * 60000)
    if (!shiftEnd) {
      const day = days.find((item) => shiftStart >= item.date && shiftStart < item.end)
      if (day) { day.shifts += 1; missingDurations += 1 }
      continue
    }
    // Clip each shift at calendar boundaries, including shifts crossing midnight or a week boundary.
    for (const day of days) {
      const minutes = (Math.min(shiftEnd.getTime(), day.end.getTime()) - Math.max(shiftStart.getTime(), day.date.getTime())) / 60000
      if (minutes > 0) { day.minutes += minutes; day.shifts += 1 }
    }
  }
  return { start, days, hours: days.reduce((sum, day) => sum + day.minutes, 0) / 60,
    unscheduledDays: days.filter((day) => day.shifts === 0).length, missingDurations }
}

export function formatHours(hours) {
  return new Intl.NumberFormat('en-GB', { maximumFractionDigits: 1 }).format(hours)
}

export function weekLabel(start) {
  const end = new Date(start)
  end.setDate(end.getDate() + 6)
  const format = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short' })
  return `${format.format(start)} - ${format.format(end)}`
}
