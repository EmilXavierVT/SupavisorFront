import { useEffect, useState } from "react"
import { fetchFromServer } from "../services/apiReader.js"
import { applicationKey, disableBrowserPush, pushSupported, registerPushWorker, saveBrowserSubscription } from "../services/browserPush.js"

export default function useBrowserPush(userId) {
  const [attempt, setAttempt] = useState(0)
  const [state, setState] = useState({ loading: true, busy: false, enabled: false, available: false, error: "", publicKey: "" })
  useEffect(() => {
    let cancelled = false
    setState(s => ({ ...s, loading: true, error: "" }))
    if (!userId) return
    if (!pushSupported()) { setState(s => ({ ...s, loading: false })); return }
    ;(async () => {
      try {
        const config = await fetchFromServer("/push/config")
        if (!config.enabled) { if (!cancelled) setState(s => ({ ...s, loading: false })); return }
        if (cancelled) return
        setState(s => ({ ...s, available: true, publicKey: config.publicKey }))
        const registration = await registerPushWorker()
        const subscription = await registration.pushManager.getSubscription()
        if (cancelled) return
        if (subscription && Notification.permission === "granted") {
          try { await saveBrowserSubscription(subscription) }
          catch (error) { if (error.status === 409) await subscription.unsubscribe(); throw error }
        }
        if (!cancelled) setState(s => ({ ...s, loading: false, available: true, enabled: Boolean(subscription) && Notification.permission === "granted", publicKey: config.publicKey }))
      } catch (error) { if (!cancelled) setState(s => ({ ...s, loading: false, error: error.message })); }
    })()
    return () => { cancelled = true }
  }, [userId, attempt])
  async function enable() {
    setState(s => ({ ...s, busy: true, error: "" }))
    try {
      // Permission must be requested directly from the click, before unrelated async work (Safari).
      const permission = await Notification.requestPermission()
      if (permission !== "granted") throw new Error(permission === "denied" ? "Notifications are blocked. Allow them in your browser settings, then try again." : "Notification permission was not granted.")
      const registration = await registerPushWorker()
      const subscription = await registration.pushManager.getSubscription() || await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: applicationKey(state.publicKey) })
      try { await saveBrowserSubscription(subscription) } catch (error) { await subscription.unsubscribe(); throw error }
      setState(s => ({ ...s, enabled: true }))
    } catch (error) { setState(s => ({ ...s, error: error.message || "Could not enable push notifications." })) }
    finally { setState(s => ({ ...s, busy: false })) }
  }
  async function disable() {
    setState(s => ({ ...s, busy: true, error: "" }))
    try { await disableBrowserPush(); setState(s => ({ ...s, enabled: false })) }
    catch (error) { setState(s => ({ ...s, error: error.message })) }
    finally { setState(s => ({ ...s, busy: false })) }
  }
  return { ...state, enable, disable, retry: () => setAttempt(value => value + 1) }
}
