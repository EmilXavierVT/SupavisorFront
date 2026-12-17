import { after, beforeEach, test } from "node:test"
import assert from "node:assert/strict"
import { clearAssignmentResponsible, fetchFromServer, getStoredUser, login, logout, setAssignmentResponsible, getAssignment, saveVenue, createStaffRequest, reviewStaffRequest, getStaffRequests } from "../src/services/apiReader.js"

const originalFetch = globalThis.fetch
const originalStorage = Object.getOwnPropertyDescriptor(globalThis, "localStorage")
let values

beforeEach(() => {
  values = new Map()
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    value: {
      getItem: (key) => values.get(key) ?? null,
      setItem: (key, value) => values.set(key, String(value)),
      removeItem: (key) => values.delete(key),
    },
  })
})

after(() => {
  globalThis.fetch = originalFetch
  if (originalStorage) Object.defineProperty(globalThis, "localStorage", originalStorage)
  else delete globalThis.localStorage
})

test("login stores the backend identity and roles without using the UI selector", async () => {
  globalThis.fetch = async () => new Response(JSON.stringify({ token: "jwt", username: "person@example.com", id: 7, role: "USER, EMPLOYEE" }), { headers: { "content-type": "application/json" } })
  await login("person@example.com", "secret")
  assert.equal(values.get("jwtToken"), "jwt")
  assert.deepEqual(JSON.parse(values.get("user")), { id: 7, email: "person@example.com", roles: ["USER", "EMPLOYEE"] })
})

test("former mock admin credentials are sent to the backend", async () => {
  let request
  globalThis.fetch = async (url, options) => {
    request = { url, options }
    return new Response("Unauthorized", { status: 401 })
  }
  await assert.rejects(() => login("admin.test@example.com", "1234"), (error) => error.status === 401)
  assert.equal(request.url, "https://supaapi.project-ice.dk/api/auth/login")
  assert.deepEqual(JSON.parse(request.options.body), { email: "admin.test@example.com", password: "1234" })
  assert.equal(values.get("jwtToken"), undefined)
  assert.equal(values.get("user"), undefined)
})

test("refresh tokens are saved before JSON is parsed", async () => {
  globalThis.fetch = async () => new Response(JSON.stringify({ ok: true }), { headers: { "content-type": "application/json", "X-Refresh-Token": "refreshed" } })
  values.set("jwtToken", "old")
  await fetchFromServer("/user/7")
  assert.equal(values.get("jwtToken"), "refreshed")
})

test("getAssignment reads an assignment by encoded id", async () => {
  values.set("jwtToken", "jwt")
  let request
  globalThis.fetch = async (url, options) => {
    request = { url, options }
    return new Response(JSON.stringify({ id: "a/b", name: "Kitchen prep" }), { headers: { "content-type": "application/json" } })
  }
  const assignment = await getAssignment("a/b")
  assert.equal(request.url, "https://supaapi.project-ice.dk/api/assignment/a%2Fb")
  assert.equal(request.options.headers.Authorization, "Bearer jwt")
  assert.deepEqual(assignment, { id: "a/b", name: "Kitchen prep" })
})

test("logout clears only the session keys", async () => {
  values.set("jwtToken", "jwt")
  values.set("user", JSON.stringify({ id: 7 }))
  values.set("unrelated", "keep")
  await logout()
  assert.equal(values.get("jwtToken"), undefined)
  assert.equal(values.get("user"), undefined)
  assert.equal(values.get("unrelated"), "keep")
})

test("malformed stored users are ignored", () => {
  values.set("user", "not-json")
  assert.equal(getStoredUser(), null)
})

test("setting the responsible person sends only the employee id to the responsible endpoint", async () => {
  let request
  globalThis.fetch = async (url, options) => {
    request = { url, options }
    return new Response(JSON.stringify({ id: 5, assignedEmployeeId: 12, assignedEmployeeName: "Anna Andersen" }), { headers: { "content-type": "application/json" } })
  }
  values.set("jwtToken", "jwt")
  const updated = await setAssignmentResponsible(5, 12)
  assert.equal(request.url, "https://supaapi.project-ice.dk/api/assignment/5/responsible")
  assert.equal(request.options.method, "PUT")
  assert.equal(request.options.headers.Authorization, "Bearer jwt")
  assert.deepEqual(JSON.parse(request.options.body), { assignedEmployeeId: 12 })
  assert.equal(updated.assignedEmployeeName, "Anna Andersen")
})

test("clearing the responsible person uses DELETE without a body", async () => {
  let request
  globalThis.fetch = async (url, options) => {
    request = { url, options }
    return new Response(JSON.stringify({ id: 5, assignedEmployeeId: null, assignedEmployeeName: null }), { headers: { "content-type": "application/json" } })
  }
  values.set("jwtToken", "jwt")
  const updated = await clearAssignmentResponsible(5)
  assert.equal(request.url, "https://supaapi.project-ice.dk/api/assignment/5/responsible")
  assert.equal(request.options.method, "DELETE")
  assert.equal(request.options.body, undefined)
  assert.equal(updated.assignedEmployeeId, null)
})

test("a rejected responsible person surfaces the server message and status", async () => {
  globalThis.fetch = async () => new Response(JSON.stringify({ status: 400, msg: "Employee is deactivated and cannot be assigned" }), { status: 400, headers: { "content-type": "application/json" } })
  values.set("jwtToken", "jwt")
  await assert.rejects(() => setAssignmentResponsible(5, 12), (error) => error.status === 400 && error.message === "Employee is deactivated and cannot be assigned")
})


test("venue edits send only editable fields, not server metadata", async () => {
  values.set("jwtToken", "jwt")
  let body
  globalThis.fetch = async (url, options) => {
    assert.ok(url.endsWith("/venue/4"))
    body = JSON.parse(options.body)
    return new Response(JSON.stringify(body), { headers: { "content-type": "application/json" } })
  }
  await saveVenue(4, { id: 4, tenantId: 99, name: "Hall", address: "Harbour 1", notes: "", active: false })
  assert.deepEqual(body, { name: "Hall", address: "Harbour 1", notes: "", active: false })
})

test("staff request errors preserve the server's validation message", async () => {
  values.set("jwtToken", "jwt")
  globalThis.fetch = async () => new Response(JSON.stringify({ message: "Assigned work not found" }), { status: 404 })
  await assert.rejects(() => createStaffRequest({ type: "SHIFT_CHANGE", assignmentId: 99 }), error => error.status === 404 && error.message === "Assigned work not found")
})

test("staff review sends the version to prevent overwriting another decision", async () => {
  values.set("jwtToken", "jwt")
  globalThis.fetch = async (url, options) => {
    assert.ok(url.endsWith("/staff-request/3"))
    assert.deepEqual(JSON.parse(options.body), { status: "APPROVED", version: 2 })
    return new Response(JSON.stringify({ message: "This request has already changed" }), { status: 409 })
  }
  await assert.rejects(() => reviewStaffRequest(3, "APPROVED", 2), error => error.status === 409)
})

test("request loading retains caller cancellation while adding a timeout", async () => {
  values.set("jwtToken", "jwt")
  const controller = new AbortController()
  globalThis.fetch = async (url, options) => {
    controller.abort()
    assert.equal(options.signal.aborted, true)
    throw options.signal.reason
  }
  await assert.rejects(() => getStaffRequests({ signal: controller.signal }), error => error.name === "AbortError")
})
