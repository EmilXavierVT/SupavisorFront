import { useCallback, useEffect, useRef, useState } from "react"
import { getNotifications, markNotificationRead, markNotificationsRead, clearNotifications } from "../services/apiReader.js"

export default function useNotifications(userId, onShiftChange) {
  const [state, setState] = useState({ items: [], unreadCount: 0, loading: true, error: "", saving: false, announcement: "" })
  const controller = useRef(null)
  const newest = useRef(null)
  const alive = useRef(false)
  const callback = useRef(onShiftChange)
  callback.current = onShiftChange
  const refresh = useCallback(async () => {
    if (!userId || !alive.current) return
    controller.current?.abort()
    const request = new AbortController(); controller.current = request
    try {
      const inbox = await getNotifications({ signal: request.signal })
      if (!alive.current || request.signal.aborted) return
      const latest = inbox.items[0]?.id || 0
      const changed = newest.current !== null && latest > newest.current
      newest.current = latest
      setState(s => ({ ...s, ...inbox, loading: false, error: "", announcement: changed ? "Your shift schedule has been updated." : s.announcement }))
      if (changed) callback.current?.()
    } catch (error) {
      if (alive.current && !request.signal.aborted) setState(s => ({ ...s, loading: false, error: error.message || "Could not load notifications." }))
    }
  }, [userId])
  useEffect(() => {
    alive.current = true; newest.current = null
    setState({ items: [], unreadCount: 0, loading: true, error: "", saving: false, announcement: "" })
    refresh()
    const wake = () => { if (!document.hidden) refresh() }
    const timer = setInterval(wake, 30000)
    window.addEventListener("focus", wake); document.addEventListener("visibilitychange", wake)
    return () => { alive.current = false; controller.current?.abort(); clearInterval(timer); window.removeEventListener("focus", wake); document.removeEventListener("visibilitychange", wake) }
  }, [refresh])
  async function markRead(id) {
    setState(s => ({ ...s, saving: true, error: "" }))
    try {
      if (id == null) {
        if (!state.items.length) return
        await markNotificationsRead(state.items[0].id)
      } else await markNotificationRead(id)
      await refresh()
      return true
    } catch (error) { if (alive.current) setState(s => ({ ...s, error: error.message || "Could not mark notifications as read." })); return false }
    finally { if (alive.current) setState(s => ({ ...s, saving: false })) }
  }
  async function clearAll() {
    if (!state.items.length || state.saving) return
    const throughId = state.items[0].id
    setState(s => ({ ...s, saving: true, error: "" }))
    try {
      await clearNotifications(throughId)
      await refresh()
    } catch (error) { if (alive.current) setState(s => ({ ...s, error: error.message || "Could not clear notifications." })) }
    finally { if (alive.current) setState(s => ({ ...s, saving: false })) }
  }
  return { ...state, refresh, markRead, clearAll }
}
