# Rock Salt's handwritten requirements: what's covered

Source: 3 photos of the builder's handwritten list, received by Karan on 26 Dec 2026 (kept outside the
repo in `~/reports/builder-demand-list/`). Status as of commit after M3b. "Phase" refers to CLAUDE.md.

Legend: **Done** = built, tested and visible in the demo. **Spec'd** = in CLAUDE.md for a later phase.
**New** = not in CLAUDE.md; needs Karan's decision (scope and quote) before building.

## Page 1: app / website
| Request | Status | Notes |
|---|---|---|
| 3 tabs: Clients, Staff, Visitor | Partly | Staff and Client portals exist (Phase 1 slice). Visitor is a placeholder landing page; the real site is Phase 4. |
| "Visitor: copy another builder's website" | Spec'd (P4) | Reproduce the *structure* (home, about, portfolio, enquiry). **Do not copy another firm's text, photos, logo or code** (copyright). Reference site still to be confirmed (open item 3). |
| Staff: Varun Singh (director), Kirandip Kaur (director), Valentine James Knight (QA manager / supervisor) | Ready | Roles map to owner, owner, supervisor. Real accounts only after contract and deposit. Answers part of open item 8 (user list). |
| Company: Rock Salt Constructions Pty Ltd, ABN blank | Waiting | ABN still needed (open item 1). |
| Sign on / sign off | **Done** | Site required, "Office / other" option, server clock. |
| Time off | **Done (assumed)** | Built as the leave type "Time off in lieu". Confirm that is what "time off" means. |
| Leave request | **Done** | Request, withdraw, approve/decline, audited. |
| Reporting from site (names) | **Done** | Site reports show who wrote them. Photos supported. |
| Customer questions | Spec'd (P3) | Client portal "requests, feedback, complaints". |
| Trades updates from site | Spec'd (P3) | Needs trades as users or a way for staff to log trade updates. Clarify which. |
| Changes in the architect plans while under construction | **New** | Not in the spec. Looks like a plan-revision / variation log. Natural home: Phase 2 document vault (versions, who approved, date, what changed). |
| Issues | **Done** | Severity, assignment, status, photos, audit. |
| Project timelines | **Done** | Stages and timeline. Real stages file still to come (open item 2). |
| On-time or delay | **Done** | Computed status. Thresholds are placeholders to confirm with Varun. |

## Page 2
| Request | Status | Notes |
|---|---|---|
| Sending enquiries to directors or trades | **New** | In-app messaging/enquiry. Not in the spec. Phase 3 is the natural place (needs trades as contacts). |
| Staff tab: Projects (name + locations) | **Done** | Name and site address as text. No map. |
| Projects (plans); structural + stormwater plans | Spec'd (P2) | Document vault. |
| Tender; Contract | Spec'd (P2) | |
| Budgeting / costing; track project costing during construction | Spec'd (P2) | Finance is the most sensitive part: most testing, real data only after contract. |
| One tab for Trades (names, emails, phone) | Spec'd (P3) | Trades directory. |
| Selecting a tradesperson shows their name on that project | Spec'd (P3) | Project-to-trade assignment; fits the directory. |
| Trades quotes + acceptance | Spec'd (P3) | |
| Stages of construction: "I will share a file" | Waiting | Open item 2. Placeholder stages are in place. |

## Page 3: "Valentine details" (staff HR / compliance record)
Driver's licence, employment contract, white card, builder's licence, qualifications/certificates
(optional), car details (rego), "tolls used (yes/no)" option, payslips.
| Item | Status | Notes |
|---|---|---|
| Licence, contract, white card, builder's licence, certificates | Spec'd (P2) | HR/compliance vault. Real documents only after contract (spec). Highly sensitive identity data. |
| Payslips | Spec'd (P2), sensitive | Storing payslip *documents* is HR vault scope. It does not conflict with decision 3 (no pay rates or payroll processing), but payslips show pay rates: treat as top-sensitivity, access owner + that person only. |
| Car details (rego) | **New (small)** | A vehicle field on the staff profile. Probably tied to tolls/travel claims: ask why it is needed. |
| "Tolls used (yes/no)" | **New (small)** | Likely a yes/no on the shift (per sign-on or per day?) for toll reimbursement. Clarify: per shift or per day, and who uses the answer. Easy to add to the sign-off screen. |

## Summary
- **Phase 1 is covered** apart from owner tools (invites/roles) and the preview/demo.
- **Everything else is either in a later phase of the spec or waiting on the client.**
- **Four things are not in the spec** and need a decision: plan-change log, enquiries/messaging,
  rego + tolls fields, and clarifying "trades updates from site".
- The staff HR list is a **Phase 2 vault**, and its contents (licences, contracts, payslips) are among the
  most sensitive data in the system. No real documents until the contract and deposit are in place.
