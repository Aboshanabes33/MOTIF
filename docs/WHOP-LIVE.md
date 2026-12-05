# Whop live (real money) checklist

The code already supports the live Whop environment. It stays off until every step below is done by the owner. No value from this list belongs in the repo, a PR or a chat.

1. In Whop (live, not sandbox): create the monthly and yearly plans and a webhook that points to `<convex site url>/whop`. Keep the plan ids and the webhook secret private.
2. On the live Convex deployment only, set `WHOP_ENV=production`, `WHOP_WEBHOOK_SECRET`, `WHOP_PLAN_ID_MONTHLY`, `WHOP_PLAN_ID_YEARLY`. The two plan ids must differ.
3. Build the app with `VITE_WHOP_ENV=production`, `VITE_WHOP_PLAN_MONTHLY`, `VITE_WHOP_PLAN_YEARLY` and `VITE_WHOP_ENABLE_PRODUCTION=true`.
4. Checkout opens only when the build and `billing:config` report the same environment and plan ids (`checkoutAllowed`). A mismatch keeps paid plans on "Coming soon".
5. Before announcing: run the sandbox checklist in `WHOP-SANDBOX.md` against live with one real low-risk purchase made by the owner, then check that `whopEvents` has one row per delivery and a replay changes nothing.

Never reuse sandbox plan ids or secrets for live.
