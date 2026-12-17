import { useEffect, useId, useRef, useState } from "react"
import { searchAddresses, verifyAddress } from "../services/apiReader.js"
import "./AddressField.css"

export function addressReady(address, addressId, original = "") {
  return Boolean(addressId) || !address.trim() || address === original
}

export default function AddressField({ value = "", addressId, onChange, required = false, original = "", disabled = false }) {
  const id = useId()
  const generation = useRef(0)
  const verification = useRef(null)
  const [active, setActive] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const [results, setResults] = useState([])
  const [state, setState] = useState({ loading: false, error: "", searched: false })
  useEffect(() => () => { generation.current++; verification.current?.abort() }, [])
  useEffect(() => {
    const controller = new AbortController()
    const revision = ++generation.current
    verification.current?.abort()
    setResults([])
    setState({ loading: false, error: "", searched: false })
    const query = value.trim()
    if (!active || addressId || disabled || query.length < 3 || query.length > 73) return () => controller.abort()
    const timer = setTimeout(async () => {
      setState({ loading: true, error: "", searched: false })
      try {
        const suggestions = await searchAddresses(query, { signal: controller.signal })
        if (revision !== generation.current || controller.signal.aborted) return
        setResults(suggestions)
        setState({ loading: false, error: "", searched: true })
      } catch (error) {
        if (revision === generation.current && !controller.signal.aborted) setState({ loading: false, error: error.message || "Address search failed.", searched: false })
      }
    }, 250)
    return () => { clearTimeout(timer); controller.abort() }
  }, [value, addressId, active, attempt, disabled])

  function change(text) {
    generation.current++
    verification.current?.abort()
    setResults([]); setActive(true)
    onChange({ address: text, addressId: null })
  }
  async function select(suggestion) {
    if (!suggestion.selectable) { change(suggestion.label); setAttempt(n => n + 1); return }
    const revision = ++generation.current
    verification.current?.abort()
    const controller = new AbortController(); verification.current = controller
    setState({ loading: true, error: "", searched: false }); setResults([])
    try {
      const verified = await verifyAddress(suggestion.id, { signal: controller.signal })
      if (revision !== generation.current || controller.signal.aborted) return
      onChange({ address: verified.label, addressId: verified.id })
      setActive(false); setState({ loading: false, error: "", searched: false })
    } catch (error) {
      if (revision === generation.current && !controller.signal.aborted) setState({ loading: false, error: error.message || "Could not verify this address.", searched: false })
    }
  }
  const tooLong = !addressId && value.trim().length > 73
  return <div className="address-field">
    <label htmlFor={id}>Address</label>
    <input id={id} name="address" value={value} onChange={event => change(event.target.value)} onFocus={() => setActive(true)} onKeyDown={event => { if (event.key === "Escape") setActive(false) }} autoComplete="off" maxLength={255} required={required} disabled={disabled} aria-describedby={`${id}-status`} placeholder="Street, house number and postcode" />
    <div id={`${id}-status`} role="status" className="address-status">
      {state.loading ? "Checking address…" : addressId ? "Verified Danish address" : tooLong ? "Shorten the search to 73 characters, then select an address." : value && value === original ? "Saved address — select a suggestion to verify it." : "Choose a complete address from the suggestions."}
      {state.searched && results.length === 0 && !addressId && <span>No addresses found. Include a house number and postcode.</span>}
    </div>
    {state.error && <div role="alert" className="address-error">{state.error} <button type="button" onClick={() => { setActive(true); setAttempt(n => n + 1) }}>Retry address search</button></div>}
    {active && results.length > 0 && <ul aria-label="Address suggestions" className="address-suggestions">{results.map((item, index) => <li key={`${item.id}-${index}`}><button type="button" onClick={() => select(item)}><span>{item.label}</span>{!item.selectable && <small>Add more details →</small>}</button></li>)}</ul>}
  </div>
}
