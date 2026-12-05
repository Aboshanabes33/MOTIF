# First-run onboarding (issue #199, option B, version 0.1.1)

Order for a new user: screens 1 to 9 on this computer, then sign-in and plan (the existing sign-in and plan screens), then screen 12 inside the app.

1. Welcome (video is a placeholder), 2. goals, 3. who you are, 4. country, 5. first Brand, 6. motion style, 7. how you heard about us, 8. Brand ready (live preview, Save), 9. saved on this computer, 10 and 11. sign-in and plans (`AuthGate`, unchanged), 12. connect your assistant (+ telemetry opt-in, off by default).
When sign-in is not configured in the build, 10 and 11 do not appear.

- Code: `src/onboarding/` (`OnboardingGate` before `AuthGate`, `OnboardingFlow`, rules in `logic.ts`), final screen mounted from `App.tsx`.
- Resume: `prefs.onboardingPhase` (`pre` or `post`), `prefs.onboardingStep`, `prefs.onboardingAnswers`. Quit and reopen continues on the saved screen.
- Existing users (completed, or with a Brand, or part way through the old modal) never see screens 1 to 9.
- Answers from screens 2, 3, 4 and 7 are only written to local `prefs.json`. No telemetry event carries them.
- Website auto-fill: `POST /api/brands/autofill` (`server/site-autofill.mjs`), only on button click. http/https only; loopback, private, link-local and reserved addresses blocked, checked on the typed address, on every redirect and again at connect time after DNS resolution; 8 s timeout; 1.5 MB page and 2 MB image caps; page scripts never run; only short plain-text fields returned; SVG logos are turned into PNG in the app and the stored logo types are unchanged.
- `motionStyle` on Brand: validation in `server/store.mjs`, Brand dialog, MCP `create_brand` / `update_brand` / `list_brands` / `get_brand`.
- Icons: `src/onboarding/icons/ICONS.md` lists sources and licenses.

## Not done / needs a person
- Design canvas "Motif Onboarding" was not reachable, so layout follows the issue text.
- Welcome video is a placeholder.
- Arabic RTL layout was checked only in code and CSS (logical properties), not by eye on every screen.
- Not run on real Windows, macOS or Linux. Plans screen can start a sandbox payment as before.
- `server/releases.mjs` still describes the published 0.1.0 downloads on purpose (no 0.1.1 release is published).
