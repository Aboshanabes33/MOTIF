# Whop Sandbox payments: code status and test plan (issue #186)

## Rules the code now follows
- Convex is the only source of subscription state. Only the signed Whop webhook (`convex/http.ts`) changes `plan`, `planStatus`, `cancelAtPeriodEnd`. The client mutation `users:choosePlan` can never set `active` for a paid plan (it records "coming soon").
- Pro access means `planStatus === "active"` with a paid plan (`hasProAccess` in `convex/whopEvents.ts`). `coming_soon`, `past_due` and `inactive` never unlock Pro.
- Signature is verified first (Standard Webhooks, 5 minute window). Bad or missing signature returns 401 and changes nothing.
- Only plan ids set in the Convex env (`WHOP_PLAN_ID_MONTHLY`, `WHOP_PLAN_ID_YEARLY`) can change access. Unknown plans are ignored.
- Events carry their own time. An older event never overwrites a newer one (`lastWhopEventAt`), so a late "activated" after "deactivated" cannot re-grant Pro. Re-delivering the same event is harmless.

| Whop event | Effect |
| --- | --- |
| `membership.activated`, `membership.went_valid`, `payment.succeeded` | active |
| `payment.failed` | `past_due` (no Pro until the next successful payment) |
| `membership.cancel_at_period_end_changed` | sets `cancelAtPeriodEnd`; access continues |
| `membership.deactivated`, `membership.went_invalid` | back to free, inactive (end of paid period) |
| `refund.created` | back to free, inactive (policy choice, change if Whop sends a separate membership event) |

## Sandbox vs production
Use two separate Convex deployments or env sets. Names only (values never go in the repo or the client bundle): `WHOP_WEBHOOK_SECRET`, `WHOP_PLAN_ID_MONTHLY`, `WHOP_PLAN_ID_YEARLY`. Dev and preview builds must point at the sandbox deployment. Production checkout stays off until the checklist below passes.

## Acceptance checklist
- [ ] Whop Sandbox app and Creator Pro plan configured (needs the Whop sandbox account, not done)
- [ ] Sandbox checkout from the MOTIF UI (not built: needs the sandbox plan id)
- [ ] Cancelled/failed checkout never grants Pro (covered by rules above; needs a real run)
- [x] Signed webhook verification tested (unit)
- [x] Duplicate and out-of-order delivery tested (unit)
- [ ] Activation, renewal, cancellation, expiry, payment failure, refund against the sandbox (logic unit-tested; payload shapes not yet confirmed against real sandbox events)
- [ ] Convex state equals Whop state (needs a real run)
- [ ] Forged client plan updates rejected (no client path writes access fields; confirm with a Convex run)
- [ ] Windows and macOS checkout return paths

## Known uncertainty
The event time field and plan field names are taken from the existing handler and Whop's docs pattern. They must be confirmed with a real sandbox payload before relying on ordering. If no time field is present the delivery timestamp is used.
