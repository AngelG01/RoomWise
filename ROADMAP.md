# RoomWise development roadmap

**Approved roadmap · 14 December 2026**  
[Progress](PROGRESS.md) · [Approved dashboard V1](dashboard-v1.png)

The MVP helps small and medium hotel owners in Bulgaria run multiple properties in Bulgarian and English. The first practical goal is to take a two-room reservation from a returning guest, record a deposit, complete the stay and see accurate figures on the dashboard.

## Working agreement

Approval of this plan does not authorize implementation. Each row has its own approval. Phase 1 records prior decisions. Later tasks are proposals.

1. Explain the next task and its tradeoffs. Wait for explicit approval. Split larger rows into separately approved steps, including API, design preview and UI implementation where relevant.
2. Review one component or page at a time. Get visual approval before building. Preserve existing work and ask before destructive changes.
3. Run the acceptance check in the last column and relevant regression tests. Cover new logic with automated tests. Check UI in both languages on desktop, tablet and phone, including keyboard use and applicable empty, loading and error states.
4. Explain the result, show a preview when possible and give repeatable test steps. Record evidence, known issues and next task in PROGRESS.md. Ask “Do you like the result, or would you like to change anything before we continue?”
5. Stay on revisions until accepted. Ask separately before starting another task.

## 1. Define the product

| Task | Purpose and lesson | Review evidence |
|---|---|---|
| 1.1 Identify users | Focus on the owner's working day | Owner accounts, multiple properties and Bulgaria first confirmed |
| 1.2 Define MVP | Learn release planning | Core operations separated from later features below |
| 1.3 Agree workflows | Connect inventory, reservations and payments | Fields and statuses recorded in PROGRESS.md |
| 1.4 Review dashboard | Establish visual hierarchy | English desktop V1 approved |
| 1.5 Review roadmap | Choose the build order | Approved |

## 2. Plan architecture and database

| Task | Purpose and lesson | Done when |
|---|---|---|
| 2.1 Draw system and hotel boundaries | Learn how React, Django and PostgreSQL share responsibility | Trace one owner switching hotels and another owner denied access on a diagram |
| 2.2 Sketch data relationships | Link contact details and payments to bookings | Walk through one guest, two rooms and a shared deposit |
| 2.3 Agree booking rules | Prevent conflicting stays | Examples settle check-in dates, pending holds, capacity, cancellations, partial arrivals and checkout cleaning |
| 2.4 Agree price precedence | Resolve overlapping rates | Hand-calculate a weekend across seasons with overrides and a later price change |
| 2.5 Define financial and occupancy metrics | Distinguish cash received from stay revenue | Examples resolve deposit status, cancellations, balances, revenue dates and chart periods |
| 2.6 Outline REST API | Understand client and server responsibilities | Sample requests cover hotel selection, invalid input and booking conflicts |
| 2.7 Choose account and privacy policies | Learn sessions and data ownership | Document sign-in, booking privacy, access and retention decisions |

**Milestone A** — Predict a complete stay's impact on availability and balances on paper.

## 3. Prepare the development environment

| Task | Purpose and lesson | Done when |
|---|---|---|
| 3.1 Inventory tools | Check compatibility | Record installed Git, Python, Node and PostgreSQL versions and gaps |
| 3.2 Resolve gaps | Make setup repeatable | Each missing tool gets separate approval and passes a version check |
| 3.3 Prepare Git and folders | Separate frontend and backend | Git status shows intended files only and ignores local secrets |
| 3.4 Document local configuration | Keep settings outside code | Example environment files use placeholders and setup steps are recorded |

## 4. Initialize Django and PostgreSQL

| Task | Purpose and lesson | Done when |
|---|---|---|
| 4.1 Create isolated Django and DRF project | Learn dependency isolation | Fresh install passes Django checks |
| 4.2 Connect PostgreSQL | Learn environment configuration | Django connects to a dedicated local database |
| 4.3 Establish account model | Plan identity before initial migrations | Migrations run on an empty test database and an owner can be created |
| 4.4 Add health endpoint | Learn HTTP and API tests | Automated check receives minimal successful JSON |

## 5. Initialize React and Tailwind

| Task | Purpose and lesson | Done when |
|---|---|---|
| 5.1 Start React with Vite | Learn development and production builds | Local page loads and production build passes |
| 5.2 Configure Tailwind | Learn utility classes | A temporary style sample works in both builds |
| 5.3 Connect health endpoint | Learn asynchronous requests | Browser displays success and handles a stopped backend |
| 5.4 Set up frontend tests | Catch rendering regressions | Sample test detects a deliberate mismatch and passes after restoration |

**Milestone B** — Both apps run locally and communicate with each other.

## 6. Build the approved visual foundation

| Task | Purpose and lesson | Done when |
|---|---|---|
| 6.1 Define theme values | Reuse Inter, teal, spacing and borders | Compare text, Cyrillic and contrast with V1 |
| 6.2 Build language selector | Separate translations from logic | EN and BG switch and persist after refresh |
| 6.3 Build shared controls | Keep forms consistent | Review button, input, select and badge individually in relevant states |
| 6.4 Build sidebar | Make navigation predictable | Active link and mobile drawer work with keyboard and touch |
| 6.5 Build header | Fit hotel, language and profile controls | Long hotel names fit at three widths |
| 6.6 Review page frame | Learn responsive layout | Compare sidebar and header with V1 and check phone content width |

## 7. Owner authentication

| Task | Purpose and lesson | Done when |
|---|---|---|
| 7.1 Register owner | Learn validation | New account succeeds and duplicate or invalid input gets useful feedback |
| 7.2 Sign in | Understand authenticated requests | Valid login opens onboarding or dashboard frame and invalid login shows a safe error |
| 7.3 Protect private pages and sign out | Learn session lifecycle | Refresh preserves login and logout blocks private data even after Back |
| 7.4 Recover access | Learn account recovery | Local test message enables reset and used or expired links fail |

**Milestone C** — An owner can create, access and leave a private account.

## 8. Build hotel workflows individually

Connect each approved feature to real data as it becomes available. Phase 9 verifies how they work together.

### Guided setup and inventory

| Task | Purpose and lesson | Done when |
|---|---|---|
| 8.1 Create hotel | Establish ownership | First-time owner saves details and resumes setup |
| 8.2 Switch hotels | Isolate properties | Switching clears stale data and another owner cannot access either hotel |
| 8.3 Manage room types | Reuse predefined and custom categories | Create, edit and remove an unused type and protect one in use |
| 8.4 Add room | Learn hotel-specific validation | Number, type, maximum occupancy and price save and duplicate numbers within a hotel fail |
| 8.5 List and edit rooms | Maintain inventory | Saved changes appear only in the correct hotel |
| 8.6 Set base rates | Learn price inheritance | Two rooms of one type can have different nightly rates |
| 8.7 Add seasonal rates (deferred) | Apply date ranges | Revisit with the owner at project completion |
| 8.8 Add weekend rates | Resolve overlapping rules | Approved weekend examples from 2.4 pass |
| 8.9 Finish onboarding | Keep setup flexible | Skip an optional step, reach dashboard and resume in settings |
| 8.10 Edit hotel settings | Maintain property details | Changes persist for selected hotel only |

### Reservations

| Task | Purpose and lesson | Done when |
|---|---|---|
| 8.13 Calculate availability | Learn date overlap | Adjacent stays, overlaps, capacity and unavailable rooms match 2.3 |
| 8.14 Quote a stay | Explain nightly prices | Multi-night breakdown matches 2.4 including custom reservation pricing |
| 8.15 Book one room | Prevent double booking | Pending and confirmed examples pass and competing confirmed bookings cannot both win |
| 8.16 Book multiple rooms | Learn database transactions | One main guest and headcount cover two rooms and a conflict saves neither |
| 8.17 List reservations | Find daily work | Date and status filters open correct details |
| 8.18 Edit and confirm | Revalidate changes | Conflicting edits preserve original stay and valid confirmation persists |
| 8.19 Cancel reservation | Preserve history | Rooms reopen and cancelled booking remains visible |
| 8.21 Build horizontal calendar | Visualize availability | Room rows and date columns align with multi-room stays |
| 8.22 Navigate dates | Keep timeline usable | Cross a month boundary and open the correct booking on phone and desktop |

### Front desk and money

| Task | Purpose and lesson | Done when |
|---|---|---|
| 8.23 Check in | Enforce allowed transitions | Approved arrivals succeed and cancelled bookings cannot check in |
| 8.24 Check out | Close stays consistently | Departure follows agreed payment and cleaning rules |
| 8.25 Manage housekeeping | Distinguish cleaning from availability | Clean, Dirty, Cleaning and Out of service persist and respect booking rules |
| 8.26 Record payments | Learn precise money storage | Cash, card, bank transfer, online and other are recorded manually against a booking |
| 8.27 Show balance and payment status | Separate booking and payment states | Unpaid, Deposit, Partially paid and Fully paid match examples across rooms |
| 8.28 Review payments | Reconcile receipts | Selected hotel's payments match booking totals for a sample day |

**Milestone D** — Complete the two-room stay from setup through checkout.

## 9. Connect the dashboard and verify workflows

| Task | Purpose and lesson | Done when |
|---|---|---|
| 9.1 Connect room metrics | Define occupancy consistently | Occupied, available and percentage reconcile including unavailable rooms |
| 9.2 Connect financial totals | Apply reporting rules | Today, month and outstanding values match 2.5 |
| 9.3 Build Today's stays | Prioritize desk work | Arrivals, departures and upcoming tabs match calendar |
| 9.4 Add housekeeping summary | Surface cleaning needs | Status counts update after room changes |
| 9.5 Add revenue chart | Read daily trends | Plotted dates reconcile with monthly total |
| 9.6 Add occupancy chart | Clarify reporting period | Labeled dates and percentages match sample stays |
| 9.7 Add recent activity | Show operational changes | Checkout appears only for its hotel |
| 9.8 Wire quick actions | Reduce navigation | New reservation, check-in and check-out open correct flows |
| 9.9 Compare dashboard with V1 | Verify all 14 widgets | Review screenshots in both languages and verify hotel switching refreshes every section |

**Milestone E** — Configured owners land on a dashboard reflecting live hotel data.

## 10. Test and polish

| Task | Purpose and lesson | Done when |
|---|---|---|
| 10.1 Rehearse complete stay | Catch integration gaps | Automated journey passes from registration through checkout and history |
| 10.2 Verify hotel separation | Protect private records | Access tests cover lists, details and totals for two owners |
| 10.3 Exercise edge cases | Protect inventory and balances | Concurrent bookings, date boundaries and repeat submissions give agreed results |
| 10.4 Review usability | Make daily work comfortable | Keyboard, contrast, long Bulgarian labels and responsive checks pass page by page |
| 10.5 Measure performance | Find slow queries and rendering | Record realistic sample size, agreed targets and timings for calendar and dashboard |
| 10.6 Run owner acceptance review | Confirm readiness | Owner completes sample scenarios and approves fixes or deferrals |

## 11. Deploy in controlled steps

| Task | Purpose and lesson | Done when |
|---|---|---|
| 11.1 Choose hosting and audience | Understand costs and responsibilities | Approve provider, region, budget, domain and pilot audience before purchases |
| 11.2 Prepare staging | Separate environments | Private deployment with sample data passes production checks |
| 11.3 Rehearse recovery | Learn backups and rollback | Restore in isolation and verify sample bookings and payments |
| 11.4 Check readiness | Protect guest data | HTTPS, secrets, monitoring, privacy review, support and rollback checklist accepted |
| 11.5 Launch pilot | Practice controlled release | After separate launch approval, deploy and verify login, hotel selection and dashboard |
| 11.6 Review pilot | Detect operational problems | Record error review, smoke tests and owner feedback before wider rollout |

**Milestone F** — A pilot is running with a tested recovery process.

Final review reminder — Ask the owner whether to resume seasonal pricing (8.7) before closing the project.

## Later releases

- **V2** — Staff accounts and permissions, subscription billing, expenses, advanced financial reports, invoices, maintenance, inventory, notes, tasks and notifications.
- **V3** — Booking.com, Airbnb and other channel integrations, advanced analytics, additional currencies and languages, international expansion.

Each later release gets its own roadmap review. The dashboard bell is a visual placeholder until notifications are available.

