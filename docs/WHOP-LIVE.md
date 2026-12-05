# Whop live (real money) checklist

The code already supports the live Whop environment. It stays off until every step below is done by the owner. No value from this list belongs in the repo, a PR or a chat.

1. In Whop (live, not sandbox): create the monthly and yearly plans and a webhook that points to `<convex site url>/whop`. Keep the plan ids and the webhook secret private.
2. On the live Convex deployment only, set `WHOP_ENV=production`, `WHOP_WEBHOOK_SECRET`, `WHOP_PLAN_ID_MONTHLY`, `WHOP_PLAN_ID_YEARLY`. The two plan ids must differ.
3. Build the app with `VITE_WHOP_ENV=production`, `VITE_WHOP_PLAN_MONTHLY`, `VITE_WHOP_PLAN_YEARLY` and `VITE_WHOP_ENABLE_PRODUCTION=true`.
4. Checkout opens only when the build and `billing:config` report the same environment and plan ids (`checkoutAllowed`). A mismatch keeps paid plans on "Coming soon".
5. Before announcing: run the sandbox checklist in `WHOP-SANDBOX.md` against live with one real low-risk purchase made by the owner, then check that `whopEvents` has one row per delivery and a replay changes nothing.

Never reuse sandbox plan ids or secrets for live.

## Live values (not secret)
- Whop store: MOTIF (Hairo HQ access). Live plans: monthly `plan_v9k2BsaZpJJxp` (50.99 SAR / month, 7 day trial), yearly `plan_HXjIIGFy0gTa6` (100.99 SAR / year, 7 day trial).
- Live Convex deployment: `astute-bullfrog-285` (ap-southeast-2). The live Whop webhook points to `https://astute-bullfrog-285.ap-southeast-2.convex.site/whop`.
- Build values for a live release: `VITE_CONVEX_URL=https://astute-bullfrog-285.ap-southeast-2.convex.cloud`, `VITE_WHOP_ENV=production`, `VITE_WHOP_PLAN_MONTHLY=plan_v9k2BsaZpJJxp`, `VITE_WHOP_PLAN_YEARLY=plan_HXjIIGFy0gTa6`, `VITE_WHOP_ENABLE_PRODUCTION=true`.
- The live Convex deployment must run the current `convex/` code (it needs `billing:config`, replay-safe webhooks and entitlements) before checkout can open.
