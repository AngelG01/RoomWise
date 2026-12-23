# RoomWise · Payments and dashboard metrics

Task 2.5 · Approved MVP defaults · Initial currency EUR

## Money received

Use the selected hotel's local dates and currency. Store exact decimal amounts and round monetary totals to the currency's smallest unit. Record actual payment dates separately from entry timestamps.

The dashboard's revenue cards and chart show **net payments received**. Explain that basis in the interface. Count each payment, including a deposit, once on its receipt date. Subtract a completed refund on its actual refund date. A booking, checkout or promise to refund moves no money. Negative days are valid. This is an operational cash view, separate from accounting reports.

- Today covers local midnight through now. Monthly revenue covers the first day of the current month through now. The chart plots each day in that same period, including zeros.
- Example: a €500 January booking with €100 received in February and €400 received in March contributes €0, €100 and €400 respectively. Checkout adds nothing. An April refund of €50 contributes −€50 in April.

## Reservations and balances

Record each receipt once for the whole reservation, with amount, method, date and deposit or regular payment designation. No automatic money transfers.

- Net paid = receipts minus completed refunds.
- Amount due = remaining stay charges plus any explicitly retained cancellation amount.
- Outstanding = the positive part of amount due minus net paid. Show excess payments separately. Never offset one guest's debt with another guest's credit.
- The dashboard sums outstanding balances for confirmed, checked-in and checked-out stays, including future confirmed bookings. Exclude unconfirmed holds and cancelled stays. Keep refund decisions visible separately.

For active and completed bookings apply the first matching status.

| Condition | Payment status |
|---|---|
| No balance due | Fully paid |
| Positive balance and no net payment | Unpaid |
| Positive balance and only deposit money remains | Deposit |
| Positive balance and some regular payment remains | Partially paid |

Link refunds to receipts to distinguish returned deposits from regular payments. Show an excess or pending refund beside the status. For cancelled stays show the cancellation and refund outcome instead of implying a payment is overdue.

## Cancellations

Keep the original receipts. Record the owner's refund or retention decision separately from the completed refund. A retention decision does not create another receipt. Leave undecided excess visible until resolved.

| Example | Expected result |
|---|---|
| €600 booking, €100 deposit, then €200 regular payment | Deposit with €500 outstanding, then Partially paid with €300 outstanding |
| €500 paid, revised stay €400 after partial cancellation | €100 excess. Refund €100 or retain it as a cancellation charge. Either choice leaves €0 outstanding |
| Full cancellation with €100 deposit, €40 retained | €60 refund pending until recorded as returned. Final net paid €40 |

## Occupancy

Use the selected hotel's local day. The live card counts distinct rooms currently checked in. Divide by rooms in service, excluding out-of-service rooms. Display one decimal place when needed. If none are in service, show “—”. Prevent marking occupied rooms out of service until guests move or check out.

Available rooms are in-service rooms free for tonight, excluding rooms still occupied, confirmed arrivals and active pending holds for tonight. Count each room once. Show cleaning readiness separately. Occupied and available counts need not add up to inventory.

Use the last seven local calendar days including today for the occupancy chart. Label today as live. Save daily closing counts for prior dates so later room changes do not rewrite history. Show missing history as unavailable.

Example: 26 rooms minus 2 out of service gives 24 in service. With 18 occupied, 2 additional confirmed arrivals and 1 other active hold, occupancy is 75% and 3 rooms are available.
