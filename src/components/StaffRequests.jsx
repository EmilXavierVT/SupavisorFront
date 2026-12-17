import { useEffect, useState } from "react"
import { createStaffRequest, getStaffRequests, reviewStaffRequest } from "../services/apiReader.js"
import "./Planning.css"
const labels = { SHIFT_CHANGE: "Request shift change", SICK: "Report sick", TIME_OFF: "Request time off" }
const emptyForm = { assignmentId: "", startTime: "", endTime: "", message: "" }
export default function StaffRequests({ admin = false, employees = [], assignments = [], requestType = null, onClose = () => {} }) {
  const [items, setItems] = useState([])
  const [error, setError] = useState("")
  const [notice, setNotice] = useState("")
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const [draft, setDraft] = useState({ type: null, ...emptyForm })
  const form = draft.type === requestType ? draft : emptyForm
  useEffect(() => { if (requestType) { setError(""); setNotice("") } }, [requestType])
  useEffect(() => {
    const controller = new AbortController()
    setLoading(true)
    getStaffRequests({ signal: controller.signal }).then(data => { if (!controller.signal.aborted) { setItems(data); setError("") } })
      .catch(error => { if (!controller.signal.aborted) setError(error.message) })
      .finally(() => { if (!controller.signal.aborted) setLoading(false) })
    return () => controller.abort()
  }, [attempt])
  async function submit(event) {
    event.preventDefault()
    if (saving) return
    setSaving(true); setError(""); setNotice("")
    try {
      await createStaffRequest({ ...form, assignmentId: form.assignmentId ? Number(form.assignmentId) : null, type: requestType })
      setDraft({ type: null, ...emptyForm }); setNotice("Submitted to your administrator."); onClose(); setAttempt(value => value + 1)
    } catch (error) { setError(error.message) } finally { setSaving(false) }
  }
  async function review(item, status) {
    setSaving(true); setError("")
    try { await reviewStaffRequest(item.id, status, item.version); setAttempt(value => value + 1) }
    catch (error) { setError(error.message) } finally { setSaving(false) }
  }
  function update(event) { const { name, value } = event.target; setDraft(current => ({ ...(current.type === requestType ? current : emptyForm), type: requestType, [name]: value })) }
  return <section className="planning-panel" aria-label={admin ? "Staff requests" : "My requests"}>
    <header><h3>{requestType ? labels[requestType] : admin ? "Staff requests" : "My requests"}</h3><button type="button" disabled={loading} onClick={() => setAttempt(value => value + 1)}>Refresh requests</button></header>
    {error && <p role="alert">{error}</p>}{notice && <p role="status">{notice}</p>}
    {requestType && <form onSubmit={submit}>
      {requestType !== "TIME_OFF" && <label>Assignment<select aria-label="Assignment" name="assignmentId" value={form.assignmentId} onChange={update} required={requestType === "SHIFT_CHANGE"}><option value="">{requestType === "SHIFT_CHANGE" ? "Select your assignment" : "No specific assignment"}</option>{assignments.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}</select></label>}
      <label>{requestType === "SHIFT_CHANGE" ? "Proposed start" : "From"}<input type="datetime-local" name="startTime" value={form.startTime} onChange={update} required /></label>
      <label>{requestType === "SHIFT_CHANGE" ? "Proposed end" : "Until"}<input type="datetime-local" name="endTime" value={form.endTime} onChange={update} min={form.startTime} required /></label>
      <label>Message (optional)<textarea name="message" value={form.message} onChange={update} maxLength={1000} /></label>
      <div className="planning-actions"><button type="button" onClick={onClose} disabled={saving}>Cancel</button><button type="submit" disabled={saving}>{saving ? "Submitting…" : "Submit request"}</button></div>
    </form>}
    {admin && <p>Review requests here, then make any needed assignment changes in the calendar.</p>}
    {loading ? <p role="status">Loading requests…</p> : items.length === 0 ? <p>No requests yet.</p> : items.map(item => <article key={item.id}>
      <strong>{labels[item.type]} · {item.status.toLowerCase()}</strong>
      {admin && <p>{employees.find(employee => employee.id === item.employeeId)?.name || employees.find(employee => employee.id === item.employeeId)?.email || `Employee #${item.employeeId}`}</p>}
      <p>{new Date(item.startTime).toLocaleString()} – {new Date(item.endTime).toLocaleString()}</p>
      {item.assignmentId && <p>Assignment: {assignments.find(a => a.id === item.assignmentId)?.name || `#${item.assignmentId}`}</p>}
      {item.message && <p>{item.message}</p>}
      {admin && item.status === "PENDING" && <div className="planning-actions"><button disabled={saving} onClick={() => review(item, "APPROVED")}>Approve</button><button disabled={saving} onClick={() => review(item, "REJECTED")}>Reject</button></div>}
    </article>)}
  </section>
}
