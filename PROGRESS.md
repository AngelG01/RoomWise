# RoomWise progress

## Completed
Initial requirements, MVP scope, visual direction and first desktop dashboard mockup (dashboard-v1.png).
Task 1.5 — [Roadmap](ROADMAP.md) approved.
Task 2.1 — [Architecture](ARCHITECTURE.md) approved.
Task 2.2 — [Database relationships](DATABASE.md) approved. Hotel IDs distinguish properties with identical names.

Task 2.3 — [Reservation rules](RESERVATION_RULES.md) and database adjustments approved. Paper examples reviewed. No runtime tests.

Task 2.4 — [Pricing rules](PRICING.md) approved. Checked a three-night stay across two seasons on paper.

Task 2.5 — [Financial calculations and dashboard metrics](FINANCIALS.md) approved. EUR initially.

Tasks 2.6 and 2.7 — [API and owner accounts](API.md) approved.
Task 3.1 — Local tools inspected. Python 3.14.7, pip 26.2.1, Node 24.11.1, npm 11.6.2, PostgreSQL 18 service running and Git 2.51.2.
Task 3.2 — No installs needed. Use the PostgreSQL 18 tools by absolute path and isolate Python dependencies.

Task 3.3 — Git initialized on main. Separate backend and frontend folders, README and ignore rules approved.

Task 3.4 — Local configuration templates and setup instructions approved.

Task 4.1 — Django 5.2.20 and DRF 3.18.3 initialized in backend/.venv. Verified initial welcome page.

Task 4.2 — Verified a live Django query on PostgreSQL 18.6 using roomwise_dev as both database and role. Psycopg 3.3.10 installed. Django database checks passed and backend/.env remains ignored. No migrations run in this task. Ready for review.

Task 4.3 — Email-based accounts.User and admin configuration approved. Five tests passed in a temporary PostgreSQL schema rolled back before applying 19 initial migrations. No pending migrations, no saved users. The local role lacks CREATEDB, so database tests need a separately provisioned test database or equivalent isolation.

Task 4.4 — Public GET /api/v1/health/ approved. Both database-free tests passed and three live requests returned HTTP 200.

Task 5.1 — React 19.3.1, TypeScript 7.0.2 and Vite 8.4.3 approved. Type check and production build passed.

Task 5.2 — Tailwind CSS and Vite plugin 4.3.5 approved. Development and production styles verified.

Task 5.3 — React health check via Vite proxy approved. Live HTTP and failure cases verified.

Task 5.4 — Frontend testing approved. Three component tests passed in jsdom with mocked fetch. A deliberate label mismatch failed as expected, then all tests passed after restoration.

Task 6.1 — Theme and bilingual Inter samples approved. Development preview at /design/.

Task 6.2 — English and Bulgarian selector approved. English defaults on first visit. Browser storage persists the choice.

Task 6.3 — Shared button approved. Primary, secondary, danger and ghost variants available at /design/#buttons.

Task 6.3 — Shared text, email, password and number input approved at /design/#inputs.

Task 6.3 — Shared select control approved at /design/#selects. Input and select share field styling and accessible labels.

Task 6.3 — Status badges approved at /design/#badges. All 13 statuses in English and Bulgarian.

Task 6.4 — Sidebar approved with eight preview destinations, bilingual labels, active links and a mobile drawer.

Task 6.5 — Header approved with sample owner, ID-based hotel selection, language switcher, notification placeholder and settings link.

Task 6.6 — Combined layout approved. Verified English at three widths and tested Bulgarian labels in components. Bulgarian visual review pending.

Task 7.1, step 1 — [Registration API](API.md) approved. All 13 backend tests passed in a rolled-back PostgreSQL schema. No persistent test accounts.

Task 7.1, step 2 — Bilingual registration design approved. /design/register/ remains a simulation.

Task 7.1, step 3 — Live registration approved. Successful creation tested in PostgreSQL with rollback and UI tested with simulated responses. No full browser submission performed.

Task 7.2, step 1 — [Sign-in API](API.md) and current account endpoint approved. All 18 backend tests passed in a rolled-back PostgreSQL schema.

Task 7.2, step 2 — Bilingual sign-in design at /design/login/ approved. This preview remains simulated.

Task 7.2, step 3 — Sign-in and automatic login after registration approved. Both redirect to /account/.

Task 7.3 — Sign-out and session checks approved. Back navigation simulated in jsdom.

Task 7.4, step 1 — Password recovery backend approved. One-hour links, bilingual email templates and local file delivery. All 27 backend tests passed.

Task 7.4, step 2 — Bilingual Forgot Password design approved at /design/forgot-password/.

Task 7.4, step 3 — Bilingual new password preview approved at /design/reset-password/.

Task 7.4, step 4 — Password recovery integration approved. All 54 frontend tests, 28 backend tests and the production build passed. Live routes and proxy validation checked. Browser layout review pending. Development email stays in backend/.mail/.

Task 8.1.1 — Hotel model and initial migration applied locally. Permanent IDs distinguish hotels sharing a name. City is optional. Defaults are Europe/Sofia and EUR. Owner deletion is protected while hotels are linked. All 32 backend tests passed in an isolated PostgreSQL schema. Django checks passed.

Task 8.1.2 — Added authenticated hotel creation, paginated listing and detail retrieval. Ownership comes from the session. All 37 backend tests passed in an isolated PostgreSQL schema. Signed-out requests through Vite returned 403 as expected.

Task 8.1.3 — Created the bilingual hotel setup preview at /design/hotel-setup/. All 56 frontend tests and the production build passed. Checked desktop and 390px mobile layouts in Chrome, including both languages on mobile.

Task 8.1.4 — Connected the approved setup form to Django on /account/. Registration and sign-in open setup for owners without hotels. Returning owners see their first saved hotel. All 59 frontend tests, 38 backend tests and the production build passed. Registration through creation and repeat login verified in an isolated PostgreSQL schema.

Task 8.2.1 — Updated the bilingual hotel selector preview with city labels, IDs for matching names and cities, selection indicators, keyboard navigation and a link to the setup preview. All 60 frontend tests and the production build passed. Checked the open menu in Chrome at 390px and 1080px.

Task 8.2.2 — Connected the account selector to owner-scoped summaries from /api/v1/auth/me/. The URL tracks hotel selection per tab. Tests cover refresh, history, inaccessible IDs and delayed session responses. All 63 frontend tests, 38 backend tests and the production build passed.

Task 8.2.3 — Enabled Add another hotel from the live account selector. Cancel restores the original selection. Saving selects the new property. All 65 frontend tests and the production build passed. Chrome verified creation, refresh and both menu entries against Django using an isolated PostgreSQL schema. Test data rolled back.

Task 8.3.1 — Added RoomType and applied hotels.0002_roomtype locally. All 42 backend tests passed in an isolated PostgreSQL schema. Django checks passed with no pending model changes.

Task 8.3.2 — Added independent copies of Single Room, Double Room, Twin Room, Triple Room, Family Room, Studio, Apartment and Suite when a hotel is created. Migration 0003 filled missing types for existing hotels. Verified preservation of custom types and rates in isolated PostgreSQL. All 44 backend tests passed. Local database verified with one hotel and eight room types.

Task 8.3.3 — Added hotel-specific room type list, create, retrieve, update and delete endpoints. Verified 50 backend tests in isolated PostgreSQL, Django checks and a signed-out 403 through Vite. Protected deletion tested with a simulated dependency.

Task 8.3.4 — Built the bilingual room types preview with per-hotel sample rates, add and edit forms, validation, empty state and deletion confirmation. All 67 frontend tests and the production build passed. Checked English desktop and Bulgarian mobile layouts and dialogs in Chrome.

Task 8.3.5 — Connected the approved editor to Django from the account page. Verified creation, refresh, price editing, hotel switching and deletion in Chrome with isolated PostgreSQL data. All 69 frontend and 50 backend tests and the production build passed.

Task 8.4.1 — Applied hotels.0004_room locally. Verified the PostgreSQL foreign key linking each room to a type in its own hotel. All 55 backend tests passed, including API deletion protection with an assigned room. Django checks passed.

Task 8.4.2 — Added owner-restricted POST /api/v1/hotels/{hotel_id}/rooms/. All 61 backend tests passed in isolated PostgreSQL, including hotel isolation, price inheritance, explicit zero rates and duplicate numbers. Django checks passed. Verified signed-out 403 through Vite.

Task 8.4.3 — Created the bilingual Add Room preview with room details, housekeeping status, inherited rates and custom prices. All 71 frontend tests and the production build passed. Checked Bulgarian phone and English desktop layouts in Chrome.

Task 8.4.4 — Connected Add Room to the selected hotel's room types, currency and creation API. The preview stays separate. All 76 frontend tests, 61 backend tests and the production build passed. Frontend tests used mocked responses and Django tests used isolated PostgreSQL. Full browser submission remains unverified.

Application layout and routing — Completed the Step 7.2 dashboard frame before 8.5. The shared sidebar and header now connect the dashboard, Room Types and Add Room. The profile includes sign-out. Chrome verified login, navigation, hotel selection and room tools at desktop and mobile widths using isolated PostgreSQL data. All 77 frontend tests and the production build passed.

Dashboard 9.4 — Added a bilingual housekeeping summary with hotel-specific counts, a segmented bar, refresh, retry and empty state. All 79 frontend tests, 63 backend tests and the production build passed. Verified the desktop chart in Chrome with 20 temporary rooms and rolled back the test schema.

Dashboard statistics — Added the four bilingual V1 cards, hotel-local date and in-service count using the shared dashboard request. All 82 frontend and 64 backend tests and the production build passed. Chrome verified the sample preview and the signed-in dashboard with isolated PostgreSQL data.

Room naming change — Updated the live form, preview, API and PostgreSQL constraint to accept spaces and punctuation in room names. Migration 0005 applied. All 83 frontend tests, 65 backend tests and the production build passed.

Dashboard revenue — Added a bilingual monthly chart with daily net payments, including zero and negative days. The preview uses sample data. The live dashboard shows an empty state until payments are connected. All 85 frontend tests and the production build passed. Checked desktop and mobile layouts in Chrome.

Dashboard sample data — Added a development-only checkbox for the four statistics cards and revenue chart on the signed-in dashboard. It starts off. Room management and housekeeping remain live. All 85 frontend tests passed, including switching back to hotel data. Production build passed and excludes the sample control.

Dashboard 9.6 — Added a bilingual seven-day occupancy chart to the dashboard. The sample week ends at 18 of 24 rooms (75%). Real history awaits daily closing counts. Missing dates remain unavailable. Verified the shared charts at desktop and 360px widths, hotel-local dates across New Year, zero occupancy, and the dashboard sample toggle.

Dashboard 9.7 (interface) — Added bilingual Recent activity below housekeeping on the main dashboard. The development checkbox shows four sample events. Live hotel-specific events and checkout isolation remain pending until the workflows exist. All 87 frontend tests and the production build passed. Checked both languages in Chrome at 360px with mock hotel data.

Dashboard 9.8 (interface) — Added bilingual quick actions in the main dashboard header. Add room works for the selected hotel. Check in, Check out and New reservation remain disabled pending those workflows. All 88 frontend tests and the production build passed. Tested matching hotel names with distinct IDs and checked English desktop and Bulgarian mobile layouts in Chrome.

Rooms 8.5a — Added a read-only, hotel-scoped room list with pagination, effective rates, capacity and housekeeping status. Verified 67 Django tests with isolated PostgreSQL using Bulgarian ICU, 90 frontend tests and the production build. Checked the desktop table and mobile cards in Chrome using mock responses.

Rooms 8.5b — Added bilingual room editing to All rooms. The dialog saves changed fields through a hotel-scoped PATCH, supports restoring the room type rate, and refreshes the list. All 70 backend tests with isolated PostgreSQL, 92 frontend tests and the production build passed. Verified English desktop and Bulgarian mobile layouts in Chrome with mock hotel data.

Rooms 8.6 — Labeled custom and inherited rates in the room list. Add and Edit show the selected room type's default when entering a custom price. Existing pricing logic is unchanged. All 93 frontend tests and the production build passed. Checked Bulgarian mobile cards and the English desktop editor in Chrome using mock data.

Hotel settings 8.10 — Owners can edit the selected hotel's name and optional city. The switcher reflects saved changes immediately. All 72 Django tests with isolated PostgreSQL, 95 frontend tests and the production build passed. Checked Bulgarian mobile and English desktop layouts in Chrome with mock data.

Guests 8.11 (retired) — Added a bilingual guest form and reloadable guest details for the selected hotel. Applied migration 0006_guest. All 76 Django tests in isolated PostgreSQL, 99 frontend tests and the production build passed. Checked English desktop and Bulgarian mobile form layouts in Chrome with simulated hotel data.

Guests 8.12 (retired) — The main Guests page lists the selected hotel's guests with paginated name and phone search. Opening a record and returning preserves the search. Switching hotels clears it. Only individual records show internal notes. All 79 backend tests with isolated PostgreSQL, 101 frontend tests and the production build passed. Verified English desktop and Bulgarian phone layouts in Chrome with simulated data.

Availability 8.13 — Added the read-only availability API and applied hotels.0007_availability for reservations and room assignments with same-hotel constraints. Checked adjacent nights, overlap, hold expiry, status changes, capacity warnings and hotel isolation. All 86 Django tests passed in isolated PostgreSQL. Django checks passed. Booking writes, concurrency protection and recording automatic cancellations are pending.

Reservation pricing 8.14 — Added a read-only quote endpoint with dated nightly rates, room subtotals, a separate total adjustment and availability checks. All 92 Django tests passed in isolated PostgreSQL. Seasonal pricing remains deferred. No booking records are written.

Reservations 8.15 (contact workflow superseded) — Added single-room booking from the dashboard, guest details and Reservations. Supports guest search, availability, capacity approval, pending or confirmed status, optional device-local deadlines, custom pricing, price review and save confirmation. Applied migration 0008_booking_requests. All 97 backend tests including competing confirmations and 105 frontend tests passed. Production build passed. Checked English desktop and Bulgarian mobile with simulated records in Chrome.

Reservations 8.16 — Added multi-room stays with independent dates and rates, combined capacity, per-room price review and atomic saves. Custom totals are allocated by cost, or by nights when all prices are zero. Verified competing two-room requests, blocked rooms and retry behavior. All 101 backend and 107 frontend tests and the production build passed. Checked Chrome with simulated English desktop and Bulgarian phone data.

Direct reservations — Removed guest profiles, directory, navigation and API. Applied migration 0009 to copy linked contact details onto bookings before dropping profiles. Tested migration with two bookings sharing a profile in isolated PostgreSQL. All 95 Django tests and 102 frontend tests passed. Production build passed. Checked mobile and desktop with sample data.

8.17 — Added the bilingual reservation list with night and status filters, pagination, expandable details and links to and from the booking form. Verified 97 backend and 104 frontend tests, production build and phone and desktop layouts using sample data.

8.18 — Pending and confirmed reservations can be edited from the list. Recheck availability, capacity, price and version on save. Preserve existing prices for unchanged rooms and dates. New reservations and quotes reject past arrivals for every room using the hotel's time zone. Verified 100 Django tests against isolated PostgreSQL, 106 frontend tests, production build and sample desktop and mobile layouts.

8.19 — Added owner-only cancellation for entire pending and confirmed bookings, including confirmation, conflict handling and cancellation timestamps. Verified room reuse, retry safety and isolation with 103 backend tests, 108 frontend tests, production build and sample desktop and mobile layouts.

8.21a — Built the approved bilingual horizontal calendar with hotel rooms grouped by type, sticky headers, collapsible groups and date navigation. Default 14 days with 7 and 30 day options. Today uses the hotel time zone. Checked desktop and scrolled mobile layouts with sample rooms. All 111 frontend tests and the production build passed.

8.21b — Connected the calendar to hotel-scoped stays for the selected period. Show pending, confirmed, checked-in and completed stays in amber, blue, green and gray. Hide expired holds and cancellations. Verified 105 backend tests with isolated PostgreSQL, 112 frontend tests, production build and sample desktop and mobile layouts.

8.22 — Calendar bars open a bilingual side panel with contact details, all rooms, dates, status, prices and notes. Reused editing and cancellation for eligible bookings. Verified hotel access restrictions and calendar refresh after changes. All 106 Django and 115 frontend tests passed, production build passed and Chrome layouts checked with sample data at 360 and 1300 pixels.

Calendar booking — Empty in-service cells from today onward open the existing form with the arrival and next-day departure. Recheck availability before selecting the room and after date changes. Saving refreshes the same range. Verified all 118 frontend tests, the production build and sample calendar clicks at phone and desktop widths.

Calendar availability and date navigation — Added sticky nightly totals for all in-service rooms, including collapsed groups. Active bookings block nights up to checkout. Empty date input no longer jumps to today during editing. Click day headings to change the start date. Owner declined drag selection. All 120 frontend tests and the production build passed. Checked date changes and aligned counts in Chrome using sample data on desktop and a horizontally scrolled phone layout.

8.23 — Added individual and group check-in to Reservations and the calendar panel. Record actual arrival times and revalidate the entire selection before updating any rooms. Require explicit dirty-room approval. Block occupied, cleaning and out-of-service rooms. Tested 110 backend tests in isolated PostgreSQL and 122 frontend tests. Production build passed. Reviewed Chrome desktop and mobile layouts with sample data.

8.24 — Checkout from Reservations and Calendar for one or all occupied rooms. Record actual departures, final charges and Dirty status atomically. Preserve original rates. Release unused nights on the calendar. Applied migration 0010_checkout_amount. Verified 113 isolated Django tests, 124 frontend tests, production build and sample English desktop and Bulgarian phone layouts.

Proration uses actual hotel-local nights divided by planned nights, with zero nights for same-day departure.

Dashboard check-in fix — Connected current occupancy, tonight's availability, checked-in guest names, room numbers, departures and the latest five check-in and checkout events. Refresh on window focus. Verified the saved local check-in without changing it. All 114 backend and 125 frontend tests passed. Production build passed.

8.25 — Added bilingual Housekeeping cards, hotel-wide counts, status and room type filters, cleaning shortcuts and occupancy labels. Block out-of-service changes for occupied rooms in the UI and API. Verified dashboard counts after writes, all 115 backend tests, 128 frontend tests and the production build. Reviewed English desktop and Bulgarian phone layouts with sample rooms.

8.26 — Added manual receipts to Reservations and the calendar panel in English and Bulgarian. Each payment covers the reservation as a whole. The approved summary shows the booking total, received amount, outstanding balance, status and history. Excess payments require confirmation in the form. Migration 0011_payment applied. All 119 backend and 130 frontend tests passed, including retries and multi-room payments. Production build passed. Checked phone and desktop layouts with synthetic data.

8.27 — Connected the checkout dialog in Reservations and Calendar to recorded payments. Show the whole reservation balance and recalculate after early departure changes. Require renewed confirmation after room or price changes. Unpaid amounts remain due and excess payments are flagged. Checkout creates no receipt or refund. All 133 frontend tests and the production build passed. Checked English desktop and Bulgarian phone layouts with sample data.

8.28 — Connected Today’s revenue to recorded payments and deposits for the selected hotel’s local receipt date. Verified midnight rollover, hotel isolation, multi-room payments, unchanged revenue on checkout, zero receipts and refresh on focus. All 120 Django tests, 134 frontend tests and the production build passed. Checked English desktop and Bulgarian phone layouts with sample data.

8.29 — Connected Outstanding to the selected hotel's unpaid balances. Includes confirmed future bookings, checked-in guests and unpaid departures. Excludes pending and cancelled stays. Excess payments stay with their own reservation. All 121 backend tests and 134 frontend tests passed along with the production build. Verified refresh on focus and reviewed English desktop and Bulgarian phone layouts with sample data.

8.30 — Connected the monthly revenue chart and today's card to one set of hotel-local daily receipt totals. Includes deposits and zero days through today. Verified hotel isolation, midnight and year rollover, checkout, multi-room payments and refresh on focus. All 121 backend tests and 134 frontend tests passed along with the production build. Reviewed English desktop and Bulgarian phone layouts with sample data.

8.31 — Connected seven-day occupancy history. Applied migration 0012 and verified the current hotel's starting counts. Room changes, check-ins and checkouts save the latest local daily counts. Unchanged days carry forward even without dashboard visits. Earlier dates remain unavailable. All 122 Django tests, 134 frontend tests and the production build passed. Reviewed English desktop and Bulgarian phone views using sample counts.

8.32 — Connected the dashboard Check in shortcut. The bilingual picker lists confirmed stays covering the hotel's current date, including late arrivals. Reuses reservation check-in confirmation, room selection and dirty-room override. Refreshes dashboard data on success. Verified all 136 frontend tests, production build and sample English desktop and Bulgarian phone layouts.

8.33 — Connected Dashboard → Check out using the shared reservation picker and existing checkout dialog. Lists occupied rooms, flags overdue and same-day departures, supports early price changes and balance review, and refreshes the dashboard after success. All 137 frontend tests and the production build passed. Checked English desktop and Bulgarian phone layouts with sample guests.

Visual refinement — Darkened the shared line color from #e2e8f0 to #adbed0 for clearer card borders and dividers without changing width or layout. Compared dashboard and checkout cards side by side in Chrome. All 137 frontend tests and the production build passed.

Design review — Prepared a temporary desktop and phone dashboard preview with warm neutrals, deep teal, serif page titles, smaller icons and the stronger borders. No live styling changed.

Dashboard design approved and applied — Warm off-white background, deep emerald and sage, serif page title and wordmark, lighter navigation, smaller icons and updated cards. Preserved stronger borders. Development sample switch moved below Recent activity. Verified English desktop and Bulgarian phone with synthetic data. All 137 frontend tests and the production build passed.

Calendar design — Applied the approved dashboard theme to the calendar and its navigation. Kept the stronger grid borders, increased row spacing and adjusted reservation colors and date controls. Verified English desktop and Bulgarian phone layouts with sample reservations, all 137 frontend tests and the production build.

Reservations design — Applied the approved theme to the list and expanded details. Added aligned desktop headings, matched status colors to Calendar and kept mobile rows flexible for multi-room stays. Verified English desktop and Bulgarian phone layouts with sample data. All 137 frontend tests and the production build passed.

New reservation design — Applied the approved theme to the shared booking form. Separated contact and stay details, grouped each room for multi-room stays and highlighted the total. The standalone desktop creation page keeps the summary in view. All 137 frontend tests and the production build passed. Reviewed English desktop and Bulgarian phone layouts with synthetic quotes.

Rooms list design — Applied the approved theme, updated the desktop table and mobile cards, and placed Room types and Add room beside the title. Reviewed sample rooms in English on desktop and Bulgarian on mobile. Production build passed. The Housekeeping occupancy refresh test failed once, then all 137 frontend tests passed with three workers.

Room Types design — Applied the approved theme to the rate table and dialogs. Updated mobile rows to wrap long names above the price and actions. Reviewed English desktop and Bulgarian phone layouts with sample rates. All 137 frontend tests and the production build passed.

Add Room design — Updated the shared create and edit form with separate room and pricing cards. The nightly rate shows its source and keeps the default visible when a custom price is entered. Reviewed English desktop and Bulgarian phone with sample rates. All 137 frontend tests passed. Rebuilt and reran 12 room tests after refining the custom rate label.

Housekeeping design — Applied the approved dashboard theme to status filters and room cards. Highlighted selected filters and occupied rooms. Adjusted the occupancy conflict test to wait for refreshed room data. Verified English desktop and Bulgarian phone layouts with sample rooms. All 137 frontend tests and the production build passed.

Settings design — Applied the shared hotel theme and separated hotel details from account actions. Verified English and Bulgarian at 1440px and 390px with sample data. Frontend build and all 137 tests passed.

Settings approved. Reviewed dashboard receipts and outstanding balance calculations for the Payments page.

8.34 — Added the four approved Payments cards using dashboard statistics for the selected hotel. Unpaid after checkout is included in outstanding once all chargeable rooms have departed. Verified 122 Django tests in a temporary PostgreSQL schema, 139 frontend tests and the production build. Reviewed English desktop and Bulgarian mobile with sample amounts.

8.35 — Added hotel-specific payment history under the summary cards. Each receipt shows the reservation's current guest and rooms, date received, method, amount and a deposit badge where applicable. Verified 123 backend tests, 141 frontend tests and the production build. Reviewed English desktop and Bulgarian phone layouts with sample data.

8.36 — Added inclusive payment history date filters with optional bounds, Apply and Clear. Filtering uses the date received and leaves dashboard totals unchanged. Verified 124 backend tests, 142 frontend tests and the production build. Reviewed English desktop and Bulgarian phone layouts with sample data.

8.37 — Added payment method filtering across history pages, alone or with dates. Verified 125 backend tests, 143 frontend tests and the production build. Reviewed English desktop and Bulgarian phone layouts using sample bank transfers.

8.38 — Added a total across all payment history pages for the selected hotel and applied filters. Deposits count once and empty results show zero. Verified 125 backend tests, 143 frontend tests and the production build. Reviewed English desktop and Bulgarian phone layouts using sample data.

8.39 — Added outstanding balances by reservation with checked-out guests first and five results per page. Uses the dashboard calculation separately from history filters. Verified 126 Django tests, 145 frontend tests and the production build. Reviewed English desktop and Bulgarian phone layouts with sample data.

8.40 — Outstanding rows open reservation details and the existing payment form. Saving refreshes balances, cards and history while preserving receipt filters. Verified 146 frontend tests and the production build. Tested partial and final payments with mocked responses and reviewed sample desktop English and mobile Bulgarian previews.

8.41 — Added Checked out only to outstanding balances. The filter applies across pages and stays active after recording a payment. Verified 126 backend tests, 147 frontend tests and the production build. Reviewed English desktop and Bulgarian mobile previews with sample data.

8.42 — Added guest name search across all outstanding balances. Partial names work in either order and combine with Checked out only. Verified 127 backend tests, 148 frontend tests and the production build. Reviewed English desktop and Bulgarian phone previews with sample data.

8.43 — Payment history supports partial guest names in either order with date and method filters. Totals include all matching receipts across pages. Verified 128 backend tests, 149 frontend tests and the production build. Reviewed English desktop and Bulgarian phone layouts with sample data.

8.44 — Payment history rows open a read-only reservation dialog with the selected receipt highlighted. Closing preserves the current page and filters. Verified 128 backend tests, 150 frontend tests and the production build. Reviewed English desktop and Bulgarian phone previews with a sample settled reservation.

8.45 — Added Payment type to history filters. Deposits and regular payments can be reviewed separately across all pages, with matching totals. Verified 129 backend tests, 151 frontend tests and the production build. Reviewed English desktop and Bulgarian phone previews with sample data.

8.46 — Export CSV downloads all matching payment history rows for the selected hotel in English or Bulgarian. Verified 131 backend tests, 152 frontend tests and the production build. Reviewed English desktop and Bulgarian phone previews with sample data. CSV contents were tested programmatically, with no Excel walkthrough.

8.47 — Early departure refunds backend. Applied migration 0013 and verified zero live refunds. Added owner-only manual refund recording after early checkout, duplicate protection and reservation balances net of refunds. All 135 backend tests passed in an isolated PostgreSQL schema. Django checks passed.

8.48 — Added immediate full and partial refunds, original charges for no refund, and deferred refunds from reservation details. Checkout and immediate refunds save together. The owner confirms money already returned. Tested with isolated PostgreSQL and sample English desktop and Bulgarian mobile previews.

8.49 — Dashboard and Payments revenue now subtract completed refunds on their hotel-local return dates. Payment history includes individual refunds and net totals. Opening a refund highlights the matching entry and shows its notes. Verified 138 backend tests, 158 frontend tests, production build and sample English desktop and Bulgarian phone layouts.

## Checkpoint
Checkpoint after 8.49 — All 138 backend and 158 frontend tests passed. The frontend production build and Django checks passed. No missing migrations were detected. The owner approved the public AngelG01/RoomWise repository for this checkpoint.

8.50 — Payment history now filters refunds and exports negative refunds on their return dates in English and Bulgarian. All 20 backend payment tests, 8 frontend payment history tests and the production build passed. Awaiting owner review.

8.51 — Added the dashboard stay schedule for confirmed arrivals today, checked-in rooms due out today and confirmed arrivals over the next seven days. Counts are per room. Verified 7 backend and 9 frontend dashboard tests, production build and sample desktop English and phone Bulgarian layouts.

8.52 — Owners can extend one checked-in room from Reservations or Calendar. Added nights use the current room rate and preserve the original charge. Confirmation rechecks availability, price and booking version. Conflicts show alternatives without transferring guests. All 142 backend and 161 frontend tests and the production build passed. Reviewed English and Bulgarian sample dialogs.

8.53 — Immediate transfers from Reservations and Calendar preserve payments, total and room history. Confirmation rechecks remaining nights, occupancy, housekeeping and capacity. The previous room becomes dirty and the dashboard records the move. Applied migration 0014 locally. All 145 backend and 162 frontend tests and the production build passed. Reviewed English and Bulgarian sample dialogs.

8.54 — Reservations and Calendar support selected room cancellations. The owner sees the revised total and any excess before confirmation. Remaining reserved rooms can still be edited and cancelled rooms retain their history. All 147 backend and 163 frontend tests and the production build passed. Reviewed English and Bulgarian sample dialogs.

## Current
8.55 — Cancellation overpayments support full return, partial return with a retained fee, or full retention. Saved decisions reserve pending funds until the owner records the exact return. Only completed refunds reduce revenue. Applied migration 0015 locally. All 150 backend and 167 frontend tests and the production build passed. Reviewed English and Bulgarian samples. Awaiting owner review.

## Upcoming
The owner chose to finish the original MVP before automatic payments. Outstanding balance CSV export remains deferred.

Continue with pending expiry. Review weekend pricing, onboarding and settings before end-to-end testing and a private pilot.

After the core MVP, revisit automatic bank transfers and online card reconciliation, required deposits and automatic confirmation once the required deposit is received. Include unmatched payments and duplicate protection. Physical POS support comes later. No payment reference implementation has been approved yet.
8.7 — Seasonal pricing deferred at the owner's request. Remind the owner during the final RoomWise review and ask whether to resume it.
Continue dashboard V1 one widget at a time after approval. Keep unavailable metrics clearly labeled until their data sources exist.

## Approved technical decisions
Django, DRF REST API, PostgreSQL, separate React/Vite frontend with Tailwind CSS, Git. Environment variables for sensitive settings.
One modular Django backend with shared PostgreSQL and hotel-specific access checks.

## Approved product decisions
Subscription SaaS for small and medium hotels in Bulgaria, international later. Owners can switch hotels. Staff later. Bulgarian and English.
Different owners must be able to use identical hotel names without conflict.
MVP includes authentication, guided hotel setup, settings, dashboard with all 14 widgets, horizontal reservation timeline, multi-room bookings, check-in/out, housekeeping and payment tracking.
Rooms have number, type, maximum occupancy and price. Predefined and custom types. Flexible type, room, seasonal, weekend and reservation pricing. Clean, dirty, cleaning or out of service.
Room type price changes automatically apply to rooms without individual overrides. Seasonal date ranges support fixed nightly prices and percentage increases or decreases. Owners choose any weekdays for special pricing.
At booking, owners can edit the nightly price or the total reservation price. Later hotel rate changes leave agreed reservation prices unchanged. No separate discount tools in the MVP.
For stays spanning different rates, sum the applicable price for each night, excluding checkout day.
Bookings track main guest and headcount. Each reservation stores first and last names, phone and optional internal notes directly. Pending, confirmed, checked in, checked out or cancelled.
Allow checkout and a new arrival on the same date. Pending bookings block selected rooms until an owner-chosen deadline, with manual removal of Pending available earlier. Warn when the guest count exceeds selected room capacity and allow an explicit owner override.
At expiry, automatically cancel a still-pending reservation, release all its rooms and retain its history. Dirty-room check-in requires a warning and explicit owner override. At checkout, show any unpaid balance and require owner confirmation to proceed. Keep the debt visible in the financial overview after checkout.
Check in or check out rooms individually or all together. Each checked-out room automatically becomes Dirty. Owners can confirm, extend, cancel or remove a pending deadline. Without a deadline, the pending reservation holds its rooms until manually confirmed or cancelled.
For early departure, the owner chooses recalculation for nights stayed, the original charge or a custom amount. Check availability before extending and suggest available alternatives if the current room is unavailable. Allow mid-stay transfers while retaining the reservation, payments and room history.
Individual room cancellation releases that room and recalculates the total. For a cancelled reservation with a deposit, the owner chooses a full refund, partial refund or retention. Derive overall status automatically and display individual room statuses. All cancelled → Cancelled. Any active checked-in room → Checked-in. All remaining rooms checked out → Checked-out. Before arrival use Pending or Confirmed according to confirmation.
Payments by cash, card, bank transfer, online or other. Unpaid, deposit, partially paid or fully paid.
Missed confirmed arrivals stay Confirmed until manual cancellation or check-in. After partial cancellation, the owner can refund or retain any overpayment. Between stays with no occupied room and a remaining confirmed arrival, the overall status is Confirmed.

## Approved design decisions
Desktop-first responsive light interface, Inter, deep teal #0F766E, white sidebar and top header. Dashboard after login. Desktop dashboard V1 (dashboard-v1.png) approved as shown.

## Known issues
Simultaneous two-tab hotel switching still needs a browser walkthrough.
Hotel setup retains the preview’s limited time zone and currency choices. Unsaved drafts do not survive a reload. Live browser walkthrough pending.
No conflict resolution policy approved for multiple rates on the same night. Exclude the three proposed overlap features from the current scope.
Set retention periods and backup handling before live use.
Occupancy history is unavailable before tracking began. Recording automatic hold expiry is pending.
