# Whop Sandbox payments: code status and test plan (issue #186)

## Rules the code follows (issue #198)
- Convex is the only source of subscription state. Only the signed Whop webhook (`convex/http.ts`) changes `plan`, `planStatus`, `cancelAtPeriodEnd`. `users:choosePlan` can never set `active` for a paid plan.
- Access is decided on the server. `users:me` returns `entitlements` computed from the verified state; `billing:assertFeature` / `requireFeature(ctx, feature)` (`convex/billing.ts`) throw unless the signed-in user's verified plan grants the feature. The client only displays what the server says. Pro means `planStatus === "active"` with a paid plan.
- Fail closed. The webhook returns 503 and changes nothing unless `WHOP_ENV` (`sandbox` or `production`, no default), `WHOP_WEBHOOK_SECRET`, `WHOP_PLAN_ID_MONTHLY` and `WHOP_PLAN_ID_YEARLY` are all set and the two plan ids differ. The client opens checkout only when `billing:config` reports the same environment and plan ids as the build (`checkoutAllowed` in `src/auth/plans.ts`). Production checkout also needs `VITE_WHOP_ENABLE_PRODUCTION=true`, which is a separate release decision; do not set it.
- Signature first (Standard Webhooks, 5 minute window). Bad or missing signature returns 401.
- Idempotency is part of the entitlement change: `applyWhop` checks and records the `webhook-id` in the `whopEvents` table in the same transaction as the plan update. A replay returns `duplicate` and changes nothing. Events with no matching account are not recorded, so a redelivery works after the user signs up.
- Identity: events match on the Whop membership id, then the Whop user id, then email. Email is only used to link those ids the first time, and never overrides an account already bound to a different Whop identity.
- Ordering: events carry their own time. An older event never overwrites a newer one. At the same instant a loss of access (deactivation, refund, dispute) beats a grant.
- A newer renewal after a refund or expiry does restore access.

| Whop event | Effect |
| --- | --- |
| `membership.activated`, `membership.went_valid`, `payment.succeeded` | active |
| `payment.failed` | `past_due` (no Pro until the next successful payment, no grace period) |
| `membership.cancel_at_period_end_changed` | sets `cancelAtPeriodEnd`; access continues until the deactivation event |
| `membership.deactivated`, `membership.went_invalid` | free, inactive (end of paid period, or immediate cancel) |
| `refund.created` | free, inactive |
| `dispute.created` (chargeback) | free, inactive. A dispute won later gives nothing back by itself; the next valid membership event does |

## Sandbox vs production
Use separate Convex deployments. Convex env names (values never go in the repo or the client bundle): `WHOP_ENV`, `WHOP_WEBHOOK_SECRET`, `WHOP_PLAN_ID_MONTHLY`, `WHOP_PLAN_ID_YEARLY`. Client build: `VITE_WHOP_ENV`, `VITE_WHOP_PLAN_MONTHLY`, `VITE_WHOP_PLAN_YEARLY`. Production payments stay disabled until the checklist passes and the owner decides.

## Repeatable sandbox checklist
1. Sandbox business has a monthly and a yearly plan. Webhook points at `https://<deployment>.convex.site/whop` with events for membership, payment, refund and dispute.
2. Set the four Convex env vars, then run `npx convex dev --once` against the sandbox deployment.
3. Build the client with the `VITE_WHOP_*` values above, sign in, choose a paid plan, finish the sandbox checkout (needs the SMS check, done by a person).
4. Expect: `users:me` shows `planStatus: active`; Pro features unlock; Convex dashboard table `whopEvents` has one row per delivery.
5. In Whop, resend the same delivery: `whopEvents` does not grow and nothing changes.
6. Cancel at period end: `cancelAtPeriodEnd` true, access stays. Let it expire or cancel immediately: back to Free.
7. Refund the sandbox payment: back to Free, `inactive`.
8. Repeat for yearly.

## Evidence status
- Automated (`tests/whop-events.test.mjs`): signature, config fail-closed, identity matching, replay, out-of-order, same-instant tie, no-account, cancel, dispute policy.
- Sandbox run against the test deployment (glad-coyote-853): see the PR description. A real paid checkout needs a person for the SMS step and has not been run.

## Known uncertainty
The dispute event name and payload, the event time field and plan field names are taken from the existing handler and Whop's docs pattern. They must be confirmed with a real sandbox payload before relying on ordering. If no time field is present the delivery timestamp is used.
