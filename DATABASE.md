# RoomWise · Database relationships

Task 2.2 · Approved model · [Architecture](ARCHITECTURE.md) · [Roadmap](ROADMAP.md)

**Required behavior** — Two owners can each create “Hotel Rila”. Neither creation nor renaming checks whether another owner uses that name. A hotel's permanent ID identifies it throughout the application.

## Relationship diagram

Each arrow goes from one record to potentially many related records. Repeated labels refer to the same table.

~~~text
Users ──► Hotels ──┬──► Room types ──┬──► Rooms ───────────────────┐
                  │                 └──► Rate rules               │
                  └────────────────────► Reservations             │
                                              ├──► Payments       │
                                              └──► Booked rooms ◄─┘
~~~

A **primary key** identifies one record, such as hotel 41. A **foreign key** points to another record, such as a room's hotel_id pointing to hotel 41. A **join table** connects two sets of records. Booked rooms lets a reservation cover multiple rooms and lets each room appear in many stays over time.

## Approved tables

Every table has its own id primary key. Fields ending in _id are foreign keys. Optional fields are marked with ?. These are planning names, not migrations.

| Table | Other fields | Purpose |
|---|---|---|
| Users | email, password hash, active flag | Django-managed account identity |
| Hotels | owner_id → Users, name, city?, time zone, currency | One owner can manage several hotels |
| Room types | hotel_id, name, default nightly rate | Predefined types copied per hotel and editable custom types |
| Rooms | hotel_id, room_type_id, room number, maximum occupancy, nightly override?, housekeeping status | The four owner-entered room fields plus operational status |
| Rate rules | room_type_id, kind, start date?, end date?, weekdays?, nightly rate | Seasonal and weekend rates inherit hotel from room type |
| Reservations | hotel_id, first_name, last_name, phone, internal_notes?, headcount, pending deadline? | One main guest. Derive dates and status from room assignments |
| Booked rooms | hotel_id, reservation_id, room_id, agreed stay amount, planned arrival and departure, status, actual check-in?, actual checkout?, cancelled at? | One record per room assignment, preserving transfers and agreed prices |
| Room transfer link | transferred_to_id on the previous assignment | Links to the next assignment in the same reservation. A same-day move permits zero nights only on the closed assignment. Charges split by elapsed nights with the exact remaining cents carried forward. |
| Payments | reservation_id, amount, method, kind, recorded time | Link each deposit or regular payment to the entire stay |

Housekeeping status lives on the room. Occupancy comes from stays. A room can be clean and occupied. Payment status and balance come from booking amounts and payments. Use decimal amounts in the hotel's currency. Price changes should leave previously agreed amounts intact.

## Rules that keep records separate

- Hotels.name has no global uniqueness rule. Use the hotel ID in URLs, lookups, selections and cache keys. Propose allowing repeated names even under one owner, with city or a short ID in the switcher to distinguish them.
- Django checks the signed-in owner's access to the selected hotel before reading or changing its records. Knowing the ID grants no access.
- Require unique pairs of (hotel_id, room number) and (hotel_id, room type name). Room 101 can exist at every property. Prevent overlapping active assignments for a room but allow a return to the same room on a later date.
- Enforce same-hotel links for room and type, and booked room and both its parents. Use Django validation and matching PostgreSQL composite foreign keys to unique parent pairs (hotel_id, id). Independent IDs alone would allow mismatched links.
- Payments inherit the hotel through their reservation. Rate rules inherit it through their room type. Filter through those parents. Never copy a deposit onto each room.
- Refunds belong to the reservation and preserve all original payment records. Each confirmed refund stores a positive amount, hotel currency, method, local refund date, optional notes, recording timestamp and a unique request key per reservation. Payment and refund writes lock the same reservation row.
- Cancellation decisions record the cancellation timestamp, reservation, retained fee, planned refund, request key and recording time. A positive planned refund remains pending until linked to one completed refund. A unique reservation and cancellation timestamp pair prevents duplicate decisions.
- Keep historic links intact when rooms or types are retired. Names and phone numbers are search terms, never proof that two guests are the same person.

## Paper walkthrough

| Owner | Hotel ID | Display name | Room number → room ID |
|---|---|---|---|
| Elena | 41 | Hotel Rila | 101 → 501, 102 → 502 |
| Boris | 82 | Hotel Rila | 101 → 901 |

Elena selects hotel 41 and enters Ivan’s name and phone directly on reservation 700. For three nights at €80 per room per night, the booked room rows link 700 to 501 and 502 at €240 each. A single €100 deposit links to 700. The balance is €480 − €100 = €380. Boris's room 901 remains available for the same dates.

| Review case | Expected outcome |
|---|---|
| Both owners create Hotel Rila and room 101 | Both succeed with distinct hotel and room IDs |
| Elena adds a second 101 at hotel 41 | Reject the duplicate within hotel 41 |
| Elena renames hotel 41 | Reservation 700 and its deposit remain linked. Hotel 82 is unchanged |
| Boris opens hotel 41 or its reservation 700 | Deny access, even though the hotel names match |
| Booking 700 includes room 901 | Reject the entire mixed-hotel booking |
| Boris reviews payments for hotel 82 | Elena's €100 deposit is absent |

## Deferred decisions

Under the [approved reservation rules](RESERVATION_RULES.md), preserve receipts and separately track refund decisions, completed refunds and retained amounts. Tasks 2.4 and 2.5 cover rate precedence, nightly detail and financial calculations. Task 2.7 confirms booking privacy and retention. Future staff access can use a separate user-to-hotel membership table without changing hotel IDs.
