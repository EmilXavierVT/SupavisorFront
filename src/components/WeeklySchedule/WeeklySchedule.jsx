import { useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { formatHours, moveWeek, startOfWeek, weeklySchedule, weekLabel } from '../../services/weeklySchedule.js'
import styles from './WeeklySchedule.module.css'

function WeekHeading({ title, week, onChange }) {
  return <header className={styles.heading}>
    <h3>{title}</h3>
    <div className={styles.navigation}>
      <button type="button" title="Previous week" aria-label="Previous week" onClick={() => onChange(moveWeek(week, -1))}><ChevronLeft size={17} /></button>
      <strong>{weekLabel(week)}</strong>
      <button type="button" title="Next week" aria-label="Next week" onClick={() => onChange(moveWeek(week, 1))}><ChevronRight size={17} /></button>
    </div>
  </header>
}

export function WeeklySchedule({ assignments, employeeId, loading, error }) {
  const [week, setWeek] = useState(startOfWeek)
  const summary = weeklySchedule(assignments, employeeId, week)
  return <section className={styles.section} aria-label="Personal weekly schedule">
    <WeekHeading title="Weekly schedule" week={week} onChange={setWeek} />
    {loading ? <p role="status">Loading schedule...</p> : error ? <p role="alert">Weekly schedule unavailable.</p> : <>
      <p className={styles.totals}>{formatHours(summary.hours)} scheduled hours · {summary.unscheduledDays} unscheduled days</p>
      <div className={styles.days}>{summary.days.map((day) => <div className={`${styles.day} ${day.shifts ? styles.working : ''}`} key={day.date.toISOString()}>
        <span>{new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric' }).format(day.date)}</span>
        <strong>{day.shifts ? `${formatHours(day.minutes / 60)} h` : 'No shift'}</strong>
      </div>)}</div>
      {summary.missingDurations > 0 && <p className={styles.note}>{summary.missingDurations} shifts have no duration and are excluded from hours.</p>}
    </>}
  </section>
}

export function WeeklyTeamSchedule({ employees, assignments, loading, error }) {
  const [week, setWeek] = useState(startOfWeek)
  const team = employees.filter((employee) => employee.isActive !== false && employee.roles?.some((role) => role.toUpperCase() === 'USER'))
  const days = weeklySchedule([], null, week).days
  return <section className={styles.section} aria-label="Team weekly schedule">
    <WeekHeading title="Team hours & availability" week={week} onChange={setWeek} />
    {loading ? <p role="status">Loading team schedule...</p> : error ? <p role="alert">Team schedule unavailable. Reload to try again.</p> : team.length === 0 ? <p>No employees available.</p> : <div className={styles.scroll}>
      <table className={styles.table}>
        <thead><tr><th scope="col">Employee</th>{days.map((day) => <th scope="col" key={day.date.toISOString()}>{new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric' }).format(day.date)}</th>)}<th scope="col">Hours</th><th scope="col">Unscheduled days</th></tr></thead>
        <tbody>{team.map((employee) => {
          const summary = weeklySchedule(assignments, employee.id, week)
          return <tr key={employee.id}><th scope="row">{employee.name || employee.email}<small>{employee.primaryCategory || employee.customRoles?.map((role) => role.roleName).join(', ')}</small></th>
            {summary.days.map((day) => <td className={day.shifts ? styles.booked : styles.free} key={day.date.toISOString()}>{day.shifts ? `${formatHours(day.minutes / 60)} h` : 'No shift'}</td>)}
            <td><strong>{formatHours(summary.hours)}{summary.missingDurations ? '+' : ''}</strong></td><td>{summary.unscheduledDays}</td></tr>
        })}</tbody>
      </table>
    </div>}
  </section>
}
