# Free vs Creator Pro (issue #184): proposed matrix

**Status: proposal, needs owner approval.** Nothing here is wired to the UI as a gate yet. The machine-readable version is `convex/entitlements.ts` (tested in `tests/entitlements.test.mjs`).

Principle: users pay MOTIF for the workspace, workflows and productivity. They bring their own AI (BYOAI). Connecting an AI provider is Free and Pro. No credits or usage billing in the first release.

| Capability | Free | Creator Pro | Why |
| --- | --- | --- | --- |
| Connect your AI provider (BYOAI) | Yes | Yes | Never a paywall |
| Core editing pipeline | Yes | Yes | Complete first experience |
| 1 brand and 1 video in total | Yes (limit) | Unlimited | From #179 |
| Multiple brand workspaces | No | Yes | Agencies, multi-channel creators |
| Reusable workflows | No | Yes | Value after the first few videos |
| Full template library (starter set free) | Starter | Full | Breadth of styles |
| Automation (batches) | No | Yes | Hours saved for frequent publishers |
| Advanced brand memory | No | Yes | Pays off with many videos |
| Extended project history | No | Yes | Convenience and storage |

Rules for adding a gate: it needs a written rationale and a concrete upgrade outcome (checked by the tests), and it must map to a server-enforced check using `can()` against the Convex subscription state (#186). The client may only read flags to render prompts.

Pricing: the initial hypothesis is $15/month, to be validated with customers. Price and plan ids are not in code: plan ids come from the Convex env (`WHOP_PLAN_ID_*`), prices live in Whop.

## What an upgrade prompt says
Shown only at the moment a user hits a Pro capability (`upgradePromptFor`). Copy names the outcome (for example "Save an edit recipe once and reuse it on every new video") and says: "Your MOTIF plan pays for MOTIF. Your AI provider's subscription and usage are separate." Cancel/manage links come with the Whop billing flow (#186).

## Open decisions for the owner
1. Approve or change the matrix above (especially which items are really worth paying for: this is a hypothesis, not validated).
2. Whether the Free limit stays 1 brand + 1 video (#179 / closed PR #181).
3. Cancellation wording: access continues until the end of the paid period (matches the webhook rules in `docs/WHOP-SANDBOX.md`).

## Not done
Per-feature gates in the UI and server mutations, the upgrade screen, and the subscription management screen. Validation with customers.
