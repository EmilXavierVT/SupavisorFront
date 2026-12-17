import { useEffect, useState } from "react"
import { getVenues, saveVenue } from "../services/apiReader.js"
import AddressField, { addressReady } from "./AddressField.jsx"
import "./Planning.css"
const empty = { name: "", address: "", addressId: null, notes: "", active: true }
export default function Venues({ onChange }) {
  const [items, setItems] = useState([])
  const [form, setForm] = useState(null)
  const [error, setError] = useState("")
  const [saving, setSaving] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const [loading, setLoading] = useState(true)
  useEffect(() => {
    const controller = new AbortController(); setLoading(true)
    getVenues({ signal: controller.signal }).then(data => { if (!controller.signal.aborted) { setItems(data); setError("") } })
      .catch(error => { if (!controller.signal.aborted) setError(error.message) })
      .finally(() => { if (!controller.signal.aborted) setLoading(false) })
    return () => controller.abort()
  }, [attempt])
  async function submit(event) {
    event.preventDefault(); if (saving) return; if (!addressReady(form.address, form.addressId, items.find(v => v.id === form.id)?.address)) { setError("Select a verified address from the suggestions."); return } setSaving(true); setError("")
    try { await saveVenue(form.id, form); setForm(null); setAttempt(v => v + 1); onChange() }
    catch (error) { setError(error.message) } finally { setSaving(false) }
  }
  function update(event) { const { name, value, type, checked } = event.target; setForm(f => ({ ...f, [name]: type === "checkbox" ? checked : value })) }
  return <section className="planning-panel"><header><h3>Venues</h3><button onClick={() => { setForm(empty); setError("") }}>Create venue</button></header>
    {error && <p role="alert">{error} <button onClick={() => setAttempt(v => v + 1)}>Retry</button></p>}
    {form && <form onSubmit={submit}><h3>{form.id ? "Edit venue" : "New venue"}</h3><label>Name<input name="name" value={form.name} onChange={update} maxLength={255} required /></label><AddressField value={form.address} addressId={form.addressId} original={items.find(v => v.id === form.id)?.address || ""} required onChange={address => setForm(current => ({ ...current, ...address }))} /><label>Notes<textarea name="notes" value={form.notes || ""} onChange={update} maxLength={1000} /></label><label><input type="checkbox" name="active" checked={form.active} onChange={update} />Active</label><div className="planning-actions"><button type="button" disabled={saving} onClick={() => setForm(null)}>Cancel</button><button disabled={saving || !addressReady(form.address, form.addressId, items.find(v => v.id === form.id)?.address)}>{saving ? "Saving…" : "Save venue"}</button></div></form>}
    {loading ? <p role="status">Loading venues…</p> : items.length === 0 ? <p>No venues yet.</p> : items.map(venue => <article key={venue.id}><strong>{venue.name}{venue.active ? "" : " · Inactive"}</strong><p>{venue.address}</p><p>{venue.notes}</p><button onClick={() => { setForm(venue); setError("") }}>Edit venue</button></article>)}
  </section>
}
