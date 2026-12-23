# CYIENT Connect mobile (pilot)

Expo SDK 58 / React Native, for Android and iOS. This is the **pilot source**, not a published app or signed production build.

## Local setup
1. Install Node 24 and npm. Run `npm ci` here.
2. Copy `.env.example` to `.env`; use the project's Supabase URL and **publishable/anon** key only. Never use a service-role key.
3. Set the API URL to the deployed `/api/mobile/v1` route.
4. Run `npm run typecheck`, then `npm start`. Use a compatible Expo development build/device.
5. For internal Android testing, configure your own Expo/EAS account and run `npx eas-cli build --platform android --profile preview`. For iOS, configure Apple signing and registered internal test devices, then build the iOS preview.

## Pilot scope
- Existing Supabase login, MFA challenge for enrolled users, mandatory initial password change.
- Role-aware work queue and issue register; trainer's school attendance with fresh foreground GPS, check-in/out, existing geofence and shift policy.
- Start a real robotics session, mark the current roster, save duration and topic; explicitly save or resume a device-encrypted draft. A draft is never presented as submitted until the server confirms it.
- Native issue reporting with photo attachments, resolution evidence (including PDFs), and role-aware reviews; leave and attendance corrections, approvals, school inventory, assessment capture and notification inbox.
- Explicit opt-in push registration. Configure the Expo project and delivery infrastructure before enabling it in a release build.
- Same database permissions and server business rules as the web app. The mobile app does not use a service key or an alternate admin login.

## Push setup (not activated automatically)
Create an Expo/EAS project, set EXPO_PUBLIC_EAS_PROJECT_ID in the mobile build and configure FCM and APNs with the project owner’s signing credentials. Deploy supabase/functions/push-dispatch only after configuring a private PUSH_DISPATCH_SECRET and EXPO_ACCESS_TOKEN in Supabase. Schedule authenticated calls using a secured server-side secret, then verify delivery, opt-out and provider receipts on physical phones. The dispatcher claims each new delivery once; the in-app inbox remains authoritative if a push is missed. Never place server keys in mobile builds.

## Release gates still required
Real Android/iOS device testing, location/permission and interrupted-network scenarios, account recovery, secure-storage behavior, accessibility and device-size testing, store signing and privacy disclosures. The complete administrative editing directory, bulk roster workflow and reporting remain web-first. Native push delivery infrastructure and background synchronisation are not activated. The web app remains the management interface until native feature parity is verified.

See [pilot and release runbook](../docs/pilot-release.md) for release preflight, separate staging, EAS configuration, signing, device matrix and release gates. QR scanning, curriculum tracking and read-only delegated school performance screens are integrated in native source.
