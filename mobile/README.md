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
- Same database permissions and server business rules as the web app. The mobile app does not use a service key or an alternate admin login.

## Release gates still required
Real Android/iOS device testing, location/permission and interrupted-network scenarios, account recovery, secure-storage behavior, accessibility and device-size testing, store signing and privacy disclosures. The full admin directory, issue attachment/resolve, attendance regularization, leave approvals, push delivery and background synchronisation still require native screens. The web app remains the management interface until native feature parity is verified.
