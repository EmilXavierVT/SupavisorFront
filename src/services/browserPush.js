import { fetchFromServer } from "./apiReader.js"

export function pushSupported() {
  return typeof navigator !== "undefined" && "serviceWorker" in navigator && "PushManager" in window && "Notification" in window
}
export function applicationKey(value) {
  const base64 = value.replace(/-/g, "+").replace(/_/g, "/")
  return Uint8Array.from(atob(base64), char => char.charCodeAt(0))
}
export async function registerPushWorker() {
  await navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" })
  return navigator.serviceWorker.ready
}
export async function saveBrowserSubscription(subscription) {
  return fetchFromServer("/push/subscription", { method: "POST", body: subscription.toJSON() })
}
export async function disableBrowserPush() {
  if (!pushSupported()) return
  const registration = await navigator.serviceWorker.getRegistration("/")
  const subscription = await registration?.pushManager.getSubscription()
  if (!subscription) return
  // Cancel at the browser first, including during offline logout. Expired endpoints are removed by the sender.
  const removed = await subscription.unsubscribe()
  if (!removed) throw new Error("Could not disable this device. Try again in your browser notification settings.")
  try { await fetchFromServer("/push/subscription", { method: "DELETE", body: { endpoint: subscription.endpoint }, signal: AbortSignal.timeout(3000) }) } catch { /* The invalid subscription cannot receive further pushes. */ }
}
