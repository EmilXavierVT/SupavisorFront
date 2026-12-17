import test from "node:test"
import assert from "node:assert/strict"
import vm from "node:vm"
import { readFileSync } from "node:fs"

function worker(windows = []) {
  const handlers = {}, shown = [], opened = []
  const self = {
    location: { origin: "https://supavisor.example" },
    addEventListener: (type, handler) => { handlers[type] = handler },
    registration: { showNotification: async (title, options) => shown.push({ title, options }) },
    clients: { matchAll: async () => windows, openWindow: async url => opened.push(url), claim: async () => {} },
    skipWaiting: async () => {},
  }
  vm.runInNewContext(readFileSync(new URL("../public/sw.js", import.meta.url), "utf8"), { self, URL })
  async function dispatch(type, data) { let pending; handlers[type]({ ...data, waitUntil: p => { pending = p } }); await pending }
  return { dispatch, shown, opened }
}

test("push displays a notification with no open app windows and opens its assignment", async () => {
  const w = worker()
  await w.dispatch("push", { data: { json: () => ({ title: "Supavisor", body: "Shift updated", tag: "shift-3", url: "/employee?assignment=7" }) } })
  assert.equal(w.shown[0].options.body, "Shift updated")
  assert.equal(w.shown[0].options.tag, "shift-3")
  await w.dispatch("notificationclick", { notification: { close() {}, data: w.shown[0].options.data } })
  assert.deepEqual(w.opened, ["https://supavisor.example/employee?assignment=7"])
})

test("notification clicks focus an existing window and reject external navigation", async () => {
  const navigated = []; let focused = false
  const w = worker([{ url: "https://supavisor.example/employee", navigate: async url => navigated.push(url), focus: async () => { focused = true } }])
  await w.dispatch("notificationclick", { notification: { close() {}, data: { url: "https://attacker.example" } } })
  assert.deepEqual(navigated, ["https://supavisor.example/employee"])
  assert.equal(focused, true)
})

test("malformed push payload still shows a safe notification", async () => {
  const w = worker()
  await w.dispatch("push", { data: { json: () => { throw new Error("bad payload") } } })
  assert.equal(w.shown.length, 1)
  assert.match(w.shown[0].options.body, /shift schedule/)
})
