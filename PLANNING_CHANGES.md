# Planning fixes

The staff calendar incorporates the calendar additions from `origin/issue-51-employee-calendar`, preserving main's server-refreshed assignment details. Day, week, and month navigation are available. Staff without a primary category can see work they are responsible for, and delegated work can be selected in shift-change requests.

Assignment cards, calendar details, and employee assignment controls show qualifications. Calendar moves send the assignment version, update the displayed assignment after success, and keep the original position on failure. Other mutation responses are no longer rendered as React children. Network requests time out after 20 seconds.

Venues can be created, edited, deactivated, and selected for assignments. Sick reports, time-off requests, and shift-change requests persist on the backend. Staff can see only their own requests; administrators can review requests in their tenant. Approval records a decision; administrators make any resulting assignment changes in the calendar.

Deploy the matching backend and apply its `db/2026-12-17_venues_staff_requests.sql` migration before releasing this frontend. No live migration or deployment was performed during implementation.

## Verification

- `npm run test:api`
- `npm run build`
- With Playwright and Chrome installed, start Vite on port 5198, then run `node tests/planning-browser.cjs`. If Playwright is installed outside this repository, set `PLAYWRIGHT_MODULE` to its module path.

The browser test intercepts all external traffic, exercises calendar dragging, qualifications, venue creation/assignment, all three staff requests, calendar views, and admin approval/rejection. It uses synthetic users and data. No e-conomic service is contacted.
