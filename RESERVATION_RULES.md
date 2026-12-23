# RoomWise · Reservation rules

Task 2.3 · Approved · [Database design](DATABASE.md) · [Progress](PROGRESS.md)

## What the calendar reserves

- Each booking belongs to one hotel, with a main guest, total headcount and one or more rooms. Use hotel and room IDs even when names and room numbers match across properties.
- Reserve nights from arrival up to, but excluding, departure. A stay from 10 to 15 April occupies five nights. Another guest can book from 15 April. The previous guest must leave before the next guest enters.
- Pending holds, confirmed stays and current stays block overlapping nights in their respective rooms. Check availability again when saving. Never save just part of a requested multi-room booking if a room is unavailable.
- Warn when headcount exceeds the selected rooms' combined capacity. Proceed only after an explicit owner override. This does not override a conflicting reservation.

## Pending holds and missed arrivals

| Event | Result |
|---|---|
| Owner sets or extends a deadline | Hold the rooms for their requested nights until the deadline |
| Owner removes the deadline | Keep Pending without automatic expiry |
| Owner confirms | Change to Confirmed and disable pending expiry |
| Owner cancels | Release affected rooms and preserve history |
| Deadline passes while still Pending | Automatically cancel the remaining hold, release rooms and preserve history |
| Confirmed guest fails to arrive | Keep Confirmed until the owner manually cancels or the guest checks in. No automatic cancellation or separate No-show status |

A missed arrival does not extend the booked dates. A previous hold deadline cannot cancel a confirmed reservation.

## Front desk actions

| Action | Behavior |
|---|---|
| Check in | Process one room or all remaining eligible arrivals. A dirty room requires a warning and explicit override |
| Check out | Process one room or all occupied rooms. Show outstanding debt and require confirmation to proceed with a balance. Keep unpaid amounts visible afterward |
| Housekeeping | Mark each room Dirty when it checks out. Leave other rooms unchanged |
| Early departure | Owner selects the charge for actual nights, the original charge or a custom amount |
| Extend a stay | Check the additional nights. If blocked, suggest available alternatives without changing the existing stay |
| Transfer | Keep the reservation, payments and prior room history. Record when the old assignment ended and the new one began |

## Cancellations and money

- Cancelling one reserved room releases it, keeps its history and recalculates the total for the remaining booking.
- If that creates an overpayment, show the difference and let the owner refund or retain it.
- If the entire reservation is cancelled with a deposit, offer full refund, partial refund or retention.
- Payment state is separate from stay status. A refund choice is not proof money moved. The MVP records payments manually. Task 2.5 will define how refunds and retained amounts appear in reports.

## Deriving the overall status

Show individual room statuses alongside the summary. Apply the first matching row. Ignore cancelled rooms after the first check.

| Condition | Overall status |
|---|---|
| Every room is cancelled | Cancelled |
| At least one room is currently checked in | Checked-in |
| Every remaining room has checked out | Checked-out |
| A confirmed arrival remains and nobody is checked in | Confirmed |
| Still awaiting confirmation | Pending |

### Example · Two rooms with a gap

| Event | Room 101 | Room 102 | Overall |
|---|---|---|---|
| 10 April, first arrival | Checked-in | Confirmed | Checked-in |
| 12 April, first departure | Checked-out | Confirmed | Confirmed |
| 13 April, second arrival | Checked-out | Checked-in | Checked-in |
| 15 April, final departure | Checked-out | Checked-out | Checked-out |

If room 102 is cancelled during the gap, the booking becomes Checked-out. Room 101's completed stay remains in history.

## Approved database adjustments

These adjustments supersede the original shared dates and single assignment per room in Task 2.2.

| Record | Approved change | Reason |
|---|---|---|
| Reservations | Add an optional pending deadline. Derive displayed dates and overall status from room assignments | Support indefinite holds and gaps between stays |
| Booked rooms | Record planned arrival and departure, actual check-in and checkout times, status and cancellation time for each assignment | Allow independent arrivals, departures and cancellations |
| Transfers | Keep a separate assignment for each period in a room. Replace the unique reservation/room pair with overlap protection for active room use | Allow 101 → 205 → 101 without erasing history or double-booking |
| Payments | Preserve original receipts and record refund decisions, completed refunds and retained amounts separately | Distinguish an owner's choice from actual payment activity |

## Review checks

These are paper examples for later automated tests. No application or database tests have run.

| Scenario | Expected result |
|---|---|
| A 10–15 April stay is followed by a request starting on 14 April, then one starting on 15 April | Reject the overlap on the 14th. Allow the 15th |
| A hold with an 18:00 deadline is confirmed at 17:55 and the guest arrives late | Still Confirmed after 18:00 until check-in or manual cancellation |
| A pending deadline is removed before it expires | The old deadline has no effect |
| €600 total, €500 received, €200 room cancelled | Revised total €400. Owner chooses refund or retention of €100 |
| Two occupied rooms, one departs with unpaid balance | After confirmation only the departing room becomes Dirty. Overall status stays Checked-in and debt remains visible |
| The only remaining arrival is tomorrow | Confirmed during the gap, as shown above |
