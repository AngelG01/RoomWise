# RoomWise · Pricing rules

Task 2.4 · Approved

- Rooms inherit changes to their type's default nightly price unless they have an individual override.
- Owners can set seasonal date ranges with fixed rates or percentage increases and decreases. They can choose any weekdays for special pricing.
- Calculate each occupied night at its applicable rate and add the amounts. Exclude the checkout date.
- At booking, the owner can edit the nightly price or the reservation total. No separate discount tools are planned for the MVP.
- Preserve the agreed price when hotel rates change. Early departures follow the [reservation rules](RESERVATION_RULES.md).

## Worked example

One room, arrival 30 June and departure 3 July, with no overlapping rules or manual edits.

| Night | Rate |
|---|---:|
| 30 June | €80 |
| 1 July | €120 |
| 2 July | €120 |
| **Total** | **€320** |

If July rates later rise to €140, the saved booking remains €320. A new quote for the same dates would be €360.

## Deferred

Fixed-rate priority, combining percentage adjustments and resolving overlapping seasonal rules are outside the current scope. This example covers different rates on separate nights. No automatic choice is specified for competing rates on the same night.
