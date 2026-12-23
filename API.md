# RoomWise · REST API and owner accounts

Tasks 2.6 and 2.7 · Approved MVP defaults

## API contract

### Owner registration

1. GET /api/v1/auth/csrf/ from the same origin. Retain the browser cookie and send the returned csrfToken in the X-CSRFToken header.
2. POST JSON to /api/v1/auth/register/ with first_name, last_name, email and password. Both names are required. Emails are trimmed and lowercased. Passwords preserve spaces, have a 128-character limit and use Django's configured validators.
3. Expect 201 with id, first_name, last_name and email. Registration signs the new owner in with a Django session cookie. The browser redirects to /account/ and checks /api/v1/auth/me/. Fetch a fresh CSRF token before the next write. Hotel setup is separate.
4. On 400, read errors by field. Each field contains a list of message and code pairs. An already registered email returns the unique code. Invalid or missing CSRF credentials return 403.

### Owner sign-in

Use the same CSRF bootstrap as registration. POST email and password as JSON to /api/v1/auth/login/ including X-CSRFToken. Preserve password whitespace. On success, expect 200 with user (id, email, first_name, last_name), a fresh csrfToken for subsequent writes and an HttpOnly Django session cookie. Use the same browser origin and keep the cookie under browser control.

Invalid input returns 400 with field errors. Wrong credentials and inactive accounts return the same 400 with errors.non_field_errors[0].code equal to invalid_credentials. CSRF failure returns 403.

GET /api/v1/auth/me/ with the session cookie returns 200 with user, hotels and first_hotel. The hotels array contains only the signed-in owner's hotel summaries (id, name and city), sorted by ID. The first_hotel field contains the first summary or null. Without an authenticated session the endpoint returns 403. Successful login and session responses use Cache-Control no-store.

An empty list opens setup. Otherwise /account/ defaults to the first hotel. The hotel query parameter records the selection independently in each tab. An unavailable ID requires explicit recovery. Django still checks ownership on each hotel request.

### Sign-out

POST /api/v1/auth/logout/ with a fresh X-CSRFToken and the current session cookie. Returns 204 after ending the current session or if already signed out. An active session requires valid CSRF credentials. GET is unsupported.

### Password recovery

Use the same CSRF bootstrap as registration for both POST requests. The two endpoints share a development throttle of 20 requests per hour per client IP in the local Django cache.

1. POST /api/v1/auth/password-reset/ with email and optional language (en or bg, default en). Valid addresses receive HTTP 202 and the same accepted status. Only eligible active accounts receive a message.
2. Read the uid and token from the fragment of the emailed /reset-password/ link. Send both along with password and confirm to POST /api/v1/auth/password-reset/confirm/. Use the configured frontend origin for email links.
3. HTTP 204 confirms success. Sign in again with the new password. Invalid, expired and previously used links return HTTP 400 with invalid_token. The lifetime is one hour. Password validation errors leave valid links usable.

### Routes

React sends JSON to Django REST Framework under /api/v1/. Use hotel-local calendar dates for stays, timestamps with offsets for events and decimal strings for money. The server calculates totals and statuses. Paginate list responses and return field errors with stable codes so React can translate them.

| Route relative to /api/v1/ | Operations |
|---|---|
| auth/ | POST register/, login/, logout/, password-reset/ and password-reset/confirm/. GET me/ for the current owner |
| hotels/ | GET owned hotels or POST a new hotel. Assign the signed-in owner automatically |
| hotels/{hotel_id}/ | GET an owned hotel. PATCH its name or city with session authentication and a fresh X-CSRFToken. |

Hotel endpoints require a signed-in session (403 otherwise). POST /api/v1/hotels/ with a fresh X-CSRFToken and JSON such as `{"name":"Hotel Rila","city":"Sofia"}`. Only name is required. City defaults to an empty string, time_zone to Europe/Sofia and currency to EUR. Owner and ID are assigned by the server. Expect 201 with id, name, city, time_zone and currency, or 400 with message and code pairs under errors by field.

GET /api/v1/hotels/?page=1 returns count, next, previous and results, ordered by ID with 25 hotels per page. GET /api/v1/hotels/{hotel_id}/ returns one hotel in the same format as creation. Missing and other owners’ hotels both return 404.

PATCH returns 200 with the saved hotel. Omitted fields stay unchanged. Name is required and limited to 150 characters. City accepts up to 100 characters and an empty string clears it. Ownership, ID, currency and time zone cannot be changed through this endpoint.

All routes below begin with /api/v1/hotels/{hotel_id}/. Switching hotels changes the URL scope and clears stale UI data. It does not change a global active hotel for all tabs.

| Route | Operations |
|---|---|
| room-types/ | GET paginated list or POST a new type |
| room-types/{id}/ | GET details, PATCH name or price, DELETE an unused type |
| rooms/ | GET a page of rooms or POST a new room. |
| rooms/{room_id}/ | PATCH selected room fields. |
| rate-rules/ | GET lists, POST new records, PATCH individual records by ID |
| availability/ | GET available rooms for the requested nights and optionally check a selection |
| calendar/ | GET stays overlapping the selected hotel dates. Supply start as YYYY-MM-DD and days as 7, 14 or 30. Each room assignment includes its reservation ID, room ID, name, reservation headcount, dates, status and pending deadline. Departure is exclusive. Cancelled and expired holds are omitted. |
| reservations/quote/ | POST proposed stays for a price preview without saving |
| reservations/ | GET 25 reservations per page ordered by first arrival and ID. POST one or more rooms together. |
| reservations/{id}/ | GET one full booking with all assignments and its current version. PATCH to save an edit. |
| reservations/{id}/cancel/ | POST the current version and optional assignment_ids to cancel selected pending or confirmed rooms. |
| reservations/{id}/check-in/ | POST version, assignment_ids and optional dirty_overrides (assignment IDs) with session and CSRF token. Returns 204 on success, 409 for stale or blocked selections. |
| reservations/{id}/check-out/ | POST version, payment_reviewed true and departures containing assignment_id, basis and amount. Returns 204 on success, 409 on conflict. |
| reservations/{id}/transfer/ | POST version and assignment_id for destinations available from today through the remaining nights. Repeat with room_id to move immediately. Dirty rooms require dirty_override and insufficient capacity requires capacity_override. Success returns 204. Conflicts return 409 without moving the guest. |
| reservations/{id}/extend/ | POST version, assignment_id, currency and departure to preview extra nights, rate, extra and total for a checked-in room. Repeat with confirm_extra equal to the quoted extra to save (204). A conflict (409) leaves the stay unchanged. Unavailable rooms return alternatives with capacity. |
| reservations/{id}/payments/ | GET the reservation payment summary or POST a manual receipt. |
| reservations/{id}/refunds/ | POST a confirmed refund after an early checkout. |
| dashboard/ | GET the selected hotel's housekeeping counts, time_zone and statistics. |

GET /api/v1/hotels/{hotel_id}/dashboard/ requires an owner session. The response includes a housekeeping object with integer counts for clean, dirty, cleaning and out_of_service. Each room counts once regardless of occupancy. An empty hotel returns four zeros. Missing sessions return 403 and inaccessible hotels return 404.

Dashboard statistics count distinct checked-in rooms and in-service rooms available tonight. Still-occupied rooms, confirmed stays and active holds for the night are excluded from availability. The in_house list includes the main booking name, room and planned departure for each occupied assignment. Activity contains up to five recent check-in, checkout and transfer events with timestamps. The transfer event identifies the destination. Reservation details link a previous room to its next assignment through transferred_to.

The dashboard schedule groups room assignments by hotel-local date. Arrivals are confirmed rooms due today. Departures are checked-in rooms due out today. Upcoming lists confirmed arrivals from tomorrow through day seven in date order. Each entry includes assignment id, name, room, arrival and departure.

The net_received_today field sums payments and deposits received today minus completed refunds returned today in the hotel's time zone. Checkout alone adds nothing. Net amounts can be negative.

Dashboard statistics also supply the Payments overview. The received_this_month field sums daily net receipts through today in the hotel's time zone. The unpaid_after_checkout field is the portion of outstanding for reservations whose chargeable rooms have all checked out. Both fields use two-place decimal strings.

The dashboard's top-level revenue object contains month (YYYY-MM) and daily_cents (integer array). Entries run from the first of the hotel's local month through today, including zeros for days with no transactions. Refunds reduce the day of return. The last entry supplies statistics.net_received_today after conversion from cents.

The dashboard returns local_date (YYYY-MM-DD) and occupancy_history keyed by the previous six hotel-local dates. Each entry contains occupied and in_service counts at the end of that day. Unchanged counts carry forward. Dates before tracking began are omitted. Use statistics for today's live counts. Zero capacity has no defined occupancy percentage.

The outstanding field returns a two-place decimal string for the selected hotel. For each reservation, sum confirmed, checked-in and checked-out room charges across all dates, using final checkout charges where available. Subtract net receipts after refunds for that reservation and count only positive balances. Pending and cancelled rooms contribute no charges. An empty total returns "0.00".

## Room type management

Use the signed-in session and include X-CSRFToken on writes. POST `{"name":"Garden Loft","default_nightly_rate":"123.45"}` to `/api/v1/hotels/{hotel_id}/room-types/`. The URL determines the hotel. A successful response returns 201 with the new id and both fields. Rates use the hotel's currency, allow zero and accept at most two decimal places. GET lists return count, next, previous and results with 25 types per page.

PATCH accepts either or both fields and returns 200. DELETE returns 204. Invalid input returns 400 with message and code pairs under errors. Duplicate names give errors.name[0].code = unique. Deleting a type assigned to a room returns 400 with errors.non_field_errors[0].code = in_use. Missing sessions or CSRF failures return 403. Unowned hotels and mismatched type IDs return 404.

## Room availability

GET `/api/v1/hotels/{hotel_id}/availability/?arrival=2027-04-15&departure=2027-04-18` while signed in. Dates use the hotel's calendar. The response includes arrival, departure, nights (3 here) and rooms with id, number, room_type_id, max_occupancy and housekeeping_status. Missing, invalid or non-increasing dates return 400.

Append `&room_id=501&room_id=502&headcount=4` to check a selection. Use actual room IDs from the response. The optional selection object reports available, capacity and requires_capacity_override. A repeated ID counts once. An unavailable or unknown room makes the whole selection unavailable and capacity null. A capacity warning requires owner approval when booking.

Out-of-service rooms and overlapping checked-in, confirmed or unexpired pending stays block availability. A pending stay without a deadline keeps blocking until its status changes. Checkout day is excluded. This read-only check neither holds inventory nor changes expired records. Booking writes must recheck conflicts under concurrency protection.

## Reservation price preview

POST `/api/v1/hotels/{hotel_id}/reservations/quote/` with the signed-in session and a fresh X-CSRFToken. Substitute an available room ID at this hotel.

```json
{
  "rooms": [
    {"room_id": 501, "arrival": "2027-06-30", "departure": "2027-07-01"},
    {"room_id": 501, "arrival": "2027-07-01", "departure": "2027-07-03", "nightly_rate": "120.00"}
  ],
  "total": "300.50"
}
```

Each entry defaults to the current room price, including a room-specific override. An optional nightly_rate replaces it for that date range only. Adjacent ranges can have different prices. Departure is excluded. With a base rate of €80, the example gives €80 + €120 + €120 = €320. The optional total adds a separate adjustment of −€19.50 for a final €300.50. Omit total to use the subtotal.

Each entry includes agreed_amount. A custom total is allocated proportionally to subtotals, or by nights if all rates are zero. Leftover cents go to the largest fractional remainders, with ties resolved in request order.

The 200 response contains currency, rooms with nightly dates and rates, room subtotals, overall subtotal, adjustment and total. Send money as nonnegative decimal strings with at most two fractional digits. Zero is valid. The response is limited to 10,000 room nights. Invalid dates, overlapping ranges for the same room or foreign room IDs return 400. An unavailable room returns 409 and no partial quote. Quotes do not save reservations, change rates or hold inventory.

## Room list

GET `/api/v1/hotels/{hotel_id}/rooms/?page=1` returns the selected hotel's rooms ordered by name or number, 25 per page. The response includes count, next, previous, currency and results. Each result includes the creation response fields plus room_type_name and occupied. Occupied means a stay is currently checked in, including overdue departures. Setting housekeeping_status to out_of_service on an occupied room returns HTTP 400 with error code occupied. The nightly_rate field reflects the override when present, including zero. Unowned hotels return 404.

## Room editing

PATCH `/api/v1/hotels/{hotel_id}/rooms/{room_id}/` with the signed-in session and a fresh X-CSRFToken. Send only changed creation fields. For example, `{"max_occupancy":3,"nightly_rate_override":null}` changes capacity and restores the room type price. A successful response returns 200 with the updated room. The creation validation rules apply. A room outside the selected hotel or a hotel outside the owner's account returns 404.

## Room creation

POST to `/api/v1/hotels/{hotel_id}/rooms/` with the signed-in session and a fresh X-CSRFToken. Replace 8 with a room type ID from the selected hotel.

```json
{"number":"001A","room_type_id":8,"max_occupancy":2}
```

Expect 201 with the submitted fields, room id, housekeeping_status, nightly_rate_override and effective nightly_rate. Omit nightly_rate_override or send null to inherit the type rate. Send a decimal string such as "95.50" for a fixed rate. "0.00" explicitly sets a free room. Housekeeping defaults to clean and also accepts dirty, cleaning and out_of_service.

The number field accepts a room name or number of 1–32 characters after trimming, including spaces, punctuation and Cyrillic. For example, “Garden Suite” and “Стая 2/Б” are valid. Maximum occupancy must be at least one. Invalid fields return 400. A duplicate name or number within the hotel gives errors.number[0].code = unique. An unknown or mismatched type gives errors.room_type_id[0].code = does_not_exist. Missing sessions and invalid CSRF credentials return 403. Unowned hotels return 404.

## Single-room reservation

POST `/api/v1/hotels/{hotel_id}/reservations/` with the signed-in session and a fresh X-CSRFToken. Supply a new UUID for each booking attempt and reuse it for an unchanged retry. Use the same rooms, dates and optional pricing fields submitted to the quote endpoint. Copy the quoted total to expected_total.

```json
{
  "request_key": "feaac978-5e1e-4e84-a145-a18822c778b5",
  "first_name": "Ivan",
  "last_name": "Petrov",
  "phone": "+359 88 000 0000",
  "internal_notes": "Late arrival",
  "headcount": 2,
  "status": "confirmed",
  "rooms": [{"room_id": 501, "arrival": "2027-04-15", "departure": "2027-04-18"}],
  "expected_total": "240.00"
}
```

For pending status, pending_deadline accepts a future ISO timestamp with an offset or null for an indefinite hold. The form uses the device time zone. Expired holds no longer block availability. Recording their automatic cancellation is pending. Only send capacity_override as true after the owner explicitly approves exceeding capacity.

The server checks availability and price under a transaction lock. Creation returns 201 with the reservation ID and agreed amount. An identical retry returns 200. Conflicts return 409 with room_unavailable, price_changed, capacity_override_required or request_key_reused. Saving blocks the dates. The cancellation workflow is pending.

## Reservation dates and edits

Use the selected hotel's time_zone from the account response. Every new arrival must be today or later in that zone. A past arrival returns HTTP 400 with code `past_arrival` under errors.rooms. The rule applies to booking and price preview.

PATCH `/api/v1/hotels/{hotel_id}/reservations/{id}/` with the full booking fields, CSRF token and the list result's version in place of request_key. Supply the same number of room assignments in list order. Pending and confirmed reservations can be edited. To confirm, send status confirmed and pending_deadline null. A stale version, expired hold, changed price or competing booking returns 409 without applying changes.

Pass `?editing={id}` on availability and quote requests when editing to exclude the original assignments. The server independently checks availability on save. An unchanged room and date range keeps its agreed price unless a rate or total is supplied. A past arrival can be retained on its original room.

## Checkout

Only checked-in assignments may depart. Use original with the agreed amount, or for early departure choose actual with the server-provided early_charge or custom with a nonnegative amount. The current flat-rate calculation prorates the agreed amount by hotel-local nights since check-in, rounded to cents. Same-day departure gives zero nights. The charge field reports the resulting price and agreed_amount preserves the original. Checkout records no payment. Owners review payments in reservation details.

### Manual payments

GET /api/v1/hotels/{hotel_id}/payments/?page=1 lists hotel transactions, 25 per page, newest transaction date and recording timestamp first. The response includes count, next, previous and results. Each row includes id, reservation_id, amount, currency, method, kind, recorded_at, guest and rooms. Use kind and id together as payment and refund IDs can overlap. Receipts have received_on and refunds have refunded_on. Amounts are positive magnitudes. Subtract rows with kind refund. Guest and room names reflect the current reservation.

Payment history accepts optional start and end query parameters in YYYY-MM-DD format. Both bounds include the transaction date (received_on or refunded_on). Filtering precedes pagination. Invalid dates and reversed ranges return HTTP 400.

GET /api/v1/hotels/{hotel_id}/payments/export/ downloads a UTF-8 CSV with a byte order mark. The export accepts the same guest, start, end, method and kind filters as payment history and includes all matching pages. The language parameter defaults to en for English labels, comma separators and decimal points. Use bg for Bulgarian labels, semicolon separators and decimal commas. Each row contains transaction and reservation IDs, transaction date, guest, rooms, type, method, signed amount and currency. Refunds have negative amounts. Pair type with transaction ID to distinguish refunds from receipts. Names and room labels starting with spreadsheet formula characters receive an apostrophe prefix in the export.

Payment history accepts an optional kind parameter. Use deposit for deposits, payment for regular payments or refund for refunds. Omitting kind includes both plus refunds. Invalid values return HTTP 400. The filter combines with guest, method and date bounds before pagination and total calculation.

The optional method parameter accepts cash, card, bank_transfer, online or other. Omit it for all methods. It combines with the date bounds before pagination. Unsupported values return HTTP 400.

GET /api/v1/hotels/{hotel_id}/payments/outstanding/?page=1 returns five reservations per page with positive balances, using the dashboard's outstanding calculation. Checked-out reservations come first, then all other eligible stays. Each group sorts by departure and reservation ID. Rows contain id, guest, rooms, arrival, departure, status, balance and currency. Dates span the chargeable rooms. Receipt history filters do not apply.

Outstanding balances and payment history accept an optional guest parameter of up to 301 characters. Each space-separated term must match part of the first or last name, ignoring case and word order. Search combines with checked_out_only for balances or date and method filters for history. It applies before pagination and before calculating the history total.

For outstanding balances, checked_out_only=true restricts results and the count to reservations where every chargeable room has checked out. The filter defaults to false and applies before pagination.

Every history page includes currency, total and refunded. Total is receipts minus refunds matching the applied filters across all pages. Refunded is the positive sum returned. Both amounts are two-place decimal strings.

The reservation list and detail include a payment object with status, received, gross_received, refunded, outstanding, excess, receipts and refunds. Received is gross_received minus refunded. GET reservations/{id}/payments/ returns that object. Cancelled and expired reservations have null payment status and retain their history.

POST to the same URL with the current version, a unique request_key (UUID), positive decimal amount, kind (deposit or payment), method (cash, card, bank_transfer, online or other) and received_on (YYYY-MM-DD, no later than today at the hotel). The owner session and CSRF token are required. The server returns the updated reservation with 201 or 200 for an identical retry. A stale version, conflicting key or inactive booking returns 409. No funds are transferred.

## Early departure refunds

For money already returned at checkout, include an optional refund object in POST reservations/{id}/check-out/ with request_key (new UUID), amount, method, confirmed true and optional notes. The checkout version covers both operations. The hotel-local checkout date is used for the refund. At least one selected room must be leaving early. The server validates the excess after the room charge changes. Invalid refund data returns 400 and rolls back checkout. Success returns 204. Refresh the reservation after any uncertain result before recording any more money.

For a deferred refund, omit refund at checkout and leave the excess on the reservation. A partial return also leaves the remaining excess available. To retain a fee, use a custom final charge that includes it. Choosing no refund restores the original charges for selected rooms.

After checkout, fetch the updated reservation. POST to reservations/{id}/refunds/ using the owner's session and CSRF token. Send the latest version, a new UUID request_key, a positive decimal amount, method (same options as receipts), refunded_on (YYYY-MM-DD), confirmed set to true and optional notes up to 500 characters. This records money already returned by the hotel. No money moves through RoomWise.

The hotel-local refund date must be on or after an early checkout and no later than today. The limit is the remaining reservation excess after all active room charges and previous refunds, excluding later receipts. Include retained fees in the custom checkout charge. An unreturned remainder stays visible as excess.

The updated reservation returns with 201 on creation or 200 for an identical retry. A conflicting request key, stale version, missing early checkout or excessive refund returns 409. Invalid input returns 400.

## Cancellation

When payment.cancellation_available is positive, POST to reservations/{id}/cancellation-decision/ with version, a fresh UUID request_key and nonnegative decimal strings refund_amount and retained. The two amounts must add up to the available excess. The decision is final for this cancellation. Saving it returns the updated booking with 201 or 200 for an identical retry. A stale version, mismatched total or conflicting key returns 409.

Payment.retained increases the charges for a remaining stay. Payment.pending_refund is reserved against later charges. Both are excluded from undecided excess. Neither changes cash received. For a completely cancelled reservation, the original total remains historical.

After returning money, POST to reservations/{id}/refunds/ with the refund fields described above and decision_id from payment.pending_decisions. Use the exact pending amount, a fresh request key and the actual hotel-local date between cancellation and today. This path requires no early checkout. A completed return reduces net receipts once and clears the pending amount.

POST `/api/v1/hotels/{hotel_id}/reservations/{id}/cancel/` with the current version, session and CSRF token. Pass assignment_ids to release selected rooms. Omit it to cancel the entire remaining reservation. Empty, duplicate or unrelated IDs return 400. A successful cancellation or repeat returns 204. Stale changes and selections containing expired, occupied or completed stays return 409 without releasing any rooms.

Cancelled assignments retain their prices and cancellation timestamps. The revised total excludes them unless the entire reservation is cancelled, when total displays the historical price. Payments remain unchanged and payment.excess shows any overpayment. No refund is issued. Edits to the remaining pending or confirmed rooms must omit cancelled assignments and use the latest version.

## Reservation list

GET `/api/v1/hotels/{hotel_id}/reservations/?date=2027-05-01&status=confirmed&page=1` returns the selected hotel's bookings. All filters are optional. A single room must match both filters. The date includes arrival and excludes departure. Results include all rooms, their dates, prices and statuses, plus contact details, notes, headcount, hold deadline, total and currency. An elapsed pending hold appears as `expired` without changing the saved status.

## Multi-room bookings

For multiple entries, send expected_amounts in the same order as the quoted rooms using each agreed_amount. Capacity counts each distinct room once. If availability or any agreed amount changes, the entire request fails with 409. A successful response includes all assignments in rooms.

Elena selects hotel 41 using GET /api/v1/hotels/. GET /api/v1/hotels/41/availability/?arrival=2027-04-15&departure=2027-04-18 returns available rooms. She sends one POST to /api/v1/hotels/41/reservations/ with this illustrative body.

~~~json
{
  "first_name": "Ivan",
  "last_name": "Petrov",
  "phone": "+359 88 000 0000",
  "internal_notes": "Late arrival",
  "headcount": 4,
  "request_key": "aa52ce84-83e7-47cb-b20b-bd00cf68c037",
  "expected_total": "480.00",
  "expected_amounts": ["240.00", "240.00"],
  "status": "confirmed",
  "rooms": [
    {"room_id": 501, "arrival": "2027-04-15", "departure": "2027-04-18"},
    {"room_id": 502, "arrival": "2027-04-15", "departure": "2027-04-18"}
  ]
}
~~~

| Case | Expected response |
|---|---|
| Two free rooms at €80 each for three nights | 201 Created with booking ID, confirmed status, both assignments and €480 total |
| Departure before arrival | 400 Bad Request with field rooms.0.departure and code invalid_dates |
| Room 502 taken before save | 409 Conflict with code room_unavailable. No partial reservation |
| Boris requests Elena's hotel 41 | 404 without hotel records, even if his hotel has the same name |
| Elena includes a room belonging to her other hotel | 400 with code invalid_room. Nothing saved |

Validate related IDs inside the authorized hotel. Recheck availability in the booking transaction with concurrency protection. Give booking and payment submissions a unique request key so retries of the same operation do not duplicate records.

## Owner accounts and privacy

- Start with email and password using Django authentication, password validation and built-in hashing. Use Django's time-limited password reset process. Return the same reset request acknowledgement regardless of account existence.
- Serve React and the API from the same origin in production. Proxy /api requests through Vite locally. Use Django server-side sessions, an HttpOnly session cookie, HTTPS and Secure cookies in production, and CSRF validation for state changes including login. Sign-out ends the session. Keep session credentials out of browser storage accessible to scripts.
- Require authenticated owner access by default. Allow public registration, login, reset and minimal health checks. Apply ownership checks to lists, detail views, aggregates and writes. Staff access is deferred.
- Store contact details and optional internal notes on each reservation. Omit these fields from price quotes.
- Keep cancelled stays and payment history for operational review. Separate guest identifiers from financial records so personal details can later be removed where appropriate. Before live use, agree retention periods by record type, deletion and backup handling, and review applicable obligations. Do not schedule automatic deletion during prototyping. Use synthetic data for development.

These are design examples only. Implementation and automated checks belong to later phases.
