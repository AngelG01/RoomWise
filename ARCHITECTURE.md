# RoomWise · System architecture

Task 2.1 · Approved · [Roadmap](ROADMAP.md) · [Progress](PROGRESS.md)

## One application serving multiple hotels

I recommend a separate React frontend, one Django backend organized into modules and one shared PostgreSQL database. This keeps deployment simple and lets a single database transaction cover all rooms in a booking. The tradeoff is that every operation must consistently respect hotel boundaries.

### How the parts communicate

~~~text
  OWNER'S BROWSER
  React displays the active hotel, calendar and forms.
  Tailwind styles the interface. Vite builds the frontend.
           │                         ▲
           │ HTTPS request           │ HTTP status + JSON
           ▼                         │
  DJANGO + DJANGO REST FRAMEWORK     │
  Identify owner → Check hotel access → Validate request
                         │              │
                    If denied,          │ If allowed, apply
                    return an error     │ booking rules
                                        ▼
  DJANGO DATABASE LAYER     Read and write hotel records
                         │              ▲
                         ▼              │
  POSTGRESQL             Store records and enforce constraints
                         Commit all booking changes together
~~~

The REST API is the agreement between browser and backend. React can request a calendar or submit a booking. Django REST Framework reads the request and formats the reply. Django decides what is allowed and calculates the result. Only the backend connects to PostgreSQL.

## Who can see which hotel?

~~~text
  Signed-in owner     Requested hotel      Django decision
  Elena ────────────► Vitosha ──────────► Allow · Vitosha only
    └── switches to ► Rila ─────────────► Allow · Rila only

  Boris ────────────► Pirin ────────────► Allow · Pirin only
    └── requests ───► Rila ─────────────► Deny  · No Rila data
~~~

This is multi-tenancy. Hotels share infrastructure while their operational records stay separate. The switcher tells Django which hotel Elena wants to use. Django independently checks her access on each request. It also checks that every room and booking belongs to that hotel, even when Elena owns both hotels. The same scope applies to lists, totals and changes.

When Elena switches to Rila, React clears Vitosha's displayed data and any unfinished room selection. A late Vitosha response must never replace Rila's calendar. Each tab sends its own hotel selection so switching tabs cannot silently redirect a booking.

## Walkthrough · One reservation for two rooms

1. **Read availability.** Elena selects Rila. React sends a GET request for the selected dates. Django checks access and returns Rila's availability.
2. **Submit once.** Elena chooses rooms 101 and 102 for one guest party. React sends one POST request containing the hotel, rooms, dates, main guest and headcount.
3. **Check again.** Django verifies access, room ownership, capacity, current availability and applicable prices. The calendar may have changed since Elena opened it.
4. **Save together.** Django coordinates the final availability check and write in a transaction with concurrency protection. PostgreSQL commits both room assignments and the reservation together. A transaction alone does not prevent competing bookings.
5. **Show the outcome.** On success, Django returns the saved reservation and total. React refreshes the calendar and affected dashboard figures. If another booking took room 102, the request fails, room 101 stays unbooked by this request and Elena can choose again.

## Growth and limits

Keep accounts, hotels, reservations and payments as modules inside Django. Future staff permissions can extend the hotel access check to ask which actions a person may perform at that property. Add background processing for integrations only when needed.

This proposal leaves the data model, conflict prevention mechanism, pricing precedence, contact retention policy, authentication method and exact API responses for later approvals.

## Review checks

These are paper walkthroughs. No software has run.

| Scenario | Expected result |
|---|---|
| Elena switches from Vitosha to Rila while a Vitosha request is still loading | Rila remains visible when the older reply arrives |
| Boris requests Rila directly | Django denies access without returning Rila records or totals |
| Elena submits a Vitosha room while booking Rila | Django rejects the mixed booking even though Elena owns both |
| A competing reservation takes room 102 | No partial reservation is created for room 101 |
