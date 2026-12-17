import { useEffect, useRef } from "react"
import "./NotificationInbox.css"

export default function NotificationInbox({ inbox, push, onClose, onOpenShift }) {
  const panel = useRef(null)
  useEffect(() => {
    const previous = document.activeElement
    panel.current?.focus()
    const close = event => {
      if (event.key === "Escape") { event.stopPropagation(); onClose() }
      if (event.key === "Tab") {
        const controls = panel.current?.querySelectorAll('button:not([disabled]), [tabindex="0"]')
        if (!controls?.length) return
        const first = controls[0], last = controls[controls.length - 1]
        if (event.shiftKey && (document.activeElement === first || document.activeElement === panel.current)) { event.preventDefault(); last.focus() }
        else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus() }
      }
    }
    document.addEventListener("keydown", close)
    return () => { document.removeEventListener("keydown", close); previous?.focus() }
  }, [])
  return <div className="employee-overlay" role="presentation" onClick={onClose}><section ref={panel} tabIndex={-1} className="employee-notifications-panel notification-inbox" role="dialog" aria-modal="true" aria-labelledby="notifications-title" onClick={event => event.stopPropagation()}>
    <div className="employee-overlay-heading"><div><p className="employee-eyebrow">Inbox</p><h2 id="notifications-title">Notifications</h2><p>{inbox.unreadCount} unread</p></div><button onClick={onClose} aria-label="Close notifications">×</button></div>
    {push && <section className="push-settings" aria-label="Device push notifications">
      <strong>Push notifications</strong>
      <p>{push.enabled ? "Enabled on this device. You will be notified when shifts change or you become responsible for an assignment, even when the app is closed." : "Get shift updates even when Supavisor is closed. Enable notifications on each device you use."}</p>
      <p>On iPhone or iPad, add Supavisor to your Home Screen, open it there, then enable notifications.</p>
      {push.loading ? <p role="status">Checking push support…</p> : push.available ? <button disabled={push.busy} onClick={push.enabled ? push.disable : push.enable}>{push.busy ? "Please wait…" : push.enabled ? "Disable push on this device" : "Enable push notifications"}</button> : <p>Push is unavailable in this browser or is not configured yet.</p>}
      {push.error && <p role="alert">{push.error} {!push.available && <button onClick={push.retry}>Retry push setup</button>}</p>}
    </section>}
    {inbox.error && <p role="alert">{inbox.error} <button onClick={inbox.refresh}>Retry notifications</button></p>}
    {inbox.loading ? <p role="status">Loading notifications…</p> : inbox.items.length === 0 ? <div className="employee-notifications-empty"><h3>No notifications yet</h3><p>Changes to your shifts will appear here.</p></div> : <ol className="notification-list">{inbox.items.map(item => <li key={item.id} className={item.readAt ? "" : "is-unread"}>
      <strong>{item.assignmentName}{!item.readAt && <span className="notification-unread">Unread</span>}</strong><p>{item.message}</p><time dateTime={item.createdAt}>{new Date(item.createdAt).toLocaleString()}</time>
      <div className="notification-actions"><button onClick={() => onOpenShift(item)}>View shift</button>{!item.readAt && <button disabled={inbox.saving} onClick={() => inbox.markRead(item.id)}>Mark as read</button>}</div>
    </li>)}</ol>}
    <div className="employee-notifications-footer"><button onClick={inbox.refresh}>Refresh</button><button className="employee-mark-read" disabled={inbox.saving || !inbox.unreadCount || !inbox.items.length} onClick={() => inbox.markRead(null)}>Mark all as read</button></div>
  </section></div>
}
