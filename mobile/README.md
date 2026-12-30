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
The Expo/EAS project is linked in app.json. Configure FCM and APNs with the project owner’s signing credentials before enabling native push. Deploy supabase/functions/push-dispatch only after configuring a private PUSH_DISPATCH_SECRET and EXPO_ACCESS_TOKEN in Supabase. Schedule authenticated calls using a secured server-side secret, then verify delivery, opt-out and provider receipts on physical phones. The dispatcher claims each new delivery once; the in-app inbox remains authoritative if a push is missed. Never place server keys in mobile builds.

## Release gates still required
Real Android/iOS device testing, location/permission and interrupted-network scenarios, account recovery, secure-storage behavior, accessibility and device-size testing, store signing and privacy disclosures. The complete administrative editing directory, bulk roster workflow and reporting remain web-first. Native push delivery infrastructure and background synchronisation are not activated. The web app remains the management interface until native feature parity is verified.

See [pilot and release runbook](../docs/pilot-release.md) for release preflight, separate staging, EAS configuration, signing, device matrix and release gates. QR scanning, curriculum tracking and read-only delegated school performance screens are integrated in native source.

## Android Studio: personal pilot (no Expo account)

The personal-pilot application ID is `com.cyientconnect.mobile.pilot`. It connects to the existing **live** CYIENT Connect Supabase and API using the public publishable key — no new database, password, or privileged key. Make only intentional changes on live records. No background location, audio capture or broad storage access is requested. In-app notifications are available; native push is not configured.

Windows (PowerShell, from your cloned repository):
```powershell
cd mobile
npm ci
npm run android:check
npm run android:prepare
```
Prerequisites: Node.js 24, Android Studio, Java 17 or 21, Android SDK Platform 37.0, Build Tools 37.0.0, NDK (side by side) 27.1.12297006, CMake 3.30.5, SDK Platform-Tools. Install through Android Studio > Settings > Languages & Frameworks > Android SDK; select Show Package Details under SDK Tools when choosing the NDK and CMake versions. Accept SDK licenses. Set ANDROID_HOME to your SDK directory if the default path is different. The script can locate Android Studio's standard Windows bundled JDK.

Open the generated `mobile/android` folder in Android Studio and wait for Gradle sync. For interactive development start `npm start` from mobile and install/run the debug variant on a USB-debugging enabled device or emulator; if using USB, `adb reverse tcp:8081 tcp:8081` can connect to Metro. For a standalone APK (no Metro), from mobile:
```powershell
npm run android:apk
```
The result is `mobile/dist/CYIENT-Connect-Pilot.apk`. Copy it to your own phone and install, or use `adb install -r dist/CYIENT-Connect-Pilot.apk`. A unique local **test** signing key is generated at `%USERPROFILE%\.cyient-connect\android-pilot.jks` and retained for local updates; keep it private and do not use it as a Play Store signing key. The GitHub Actions build uses a separate ephemeral pilot key on each run, so uninstall a previous CI-signed pilot before installing a differently signed build (this removes local drafts). Do not uninstall with unsaved drafts.

This command creates `mobile/.env.local` and regenerates the Android native folder from source. It will not overwrite an unrelated .env.local. It includes only the public client credentials. Do not store production secrets there. The `android` folder is generated, not tracked; avoid putting permanent manual changes there. To return to a staging/EAS build, remove or rename only the generated .env.local and regenerate the native folder with your intended configuration. The existing EAS preview safeguard still requires a distinct staging backend.

### Personal-device acceptance checklist
- Install and launch without Metro, then sign in using your existing account. Check profile and visible roles; sign out and reopen.
- Trainer: use real school GPS; deny/re-grant location permission; verify checks and history. Do not create artificial attendance on live records.
- Session: start and finish a genuine class, test draft recovery with non-sensitive data only, record duration and marks.
- Issues: view reports; only create actual issues and resolve with actual proof. Verify photo/PDF attachments.
- Admin: overview, aggregate reports, requests and approvals; full directory management remains on the website (open via Home).
- Confirm QR scanning, offline error messaging, keyboard layout, Android back gesture, and app foreground/background behavior.
- Play Store release still requires a production application ID, a private release signing key, Google Play Console and real-device verification. This is not a store release.

## Android 2.0 design refresh

The native pilot uses a shared light/dark/system color and typography system, role-tailored bottom navigation, live dashboard metrics, compact school reporting, searchable selections, native date/time pickers, and focused attendance, session and issue workflows. No API or database schema changes are required. The isolated `preview/index.tsx` is a development-only web rendering harness with synthetic sample records and disabled writes; the APK entry remains `expo/AppEntry`.

### Pilot 2.1
- Profile displays staff directory details and assigned school; logout and password changes are distinct actions.
- Password recovery opens the existing secure website reset flow (browser session handles email callback).
- Trainers manage active classes and student records for their assigned school using authenticated Supabase RLS. No production schema changes. Existing records and session history remain intact.
- Cyient Foundation mark sourced from the official foundation website; AI Labs for Schools is a text label pending an approved standalone logo.
- Run `node --experimental-strip-types --test tests/roster.test.mjs` for validation tests. Perform physical-device login, roster, reset-email and GPS tests before distribution.

### Android 2.2 — native administrator and one-time release setup

The admin app now has native school creation with the assigned trainer login, school editing and archive/restore, trainer replacement and history, provider creation, and filtered student and trainer-attendance directories. It uses the authenticated live mobile admin endpoint; the website remains the interface for bulk imports and deeper reports. The supplied CyAILS mark is displayed alongside the Foundation mark. Use only genuine live records during device acceptance.

The app checks official public GitHub releases on launch and in More > App updates. Existing pre-2.2 apps do not have this checker. A new download/install is needed to move to this version. The first permanently signed release may require one final uninstall of a prior cloud pilot; sync drafts first.

On the repository owner's Windows PC (GitHub CLI installed with an authenticated repository-owner account):
1. Check out the `android-pilot` branch and run `npm ci` inside `mobile`.
2. Run `gh auth login` if necessary, then `npm run android:signing:setup`. This creates a permanent signing key in the owner's home directory and adds its two encrypted GitHub Actions secrets. Keep a private offline backup of both signing files. Do not commit them.
3. Open GitHub Actions > Android personal pilot > Run workflow, select `android-pilot`. The workflow publishes the public release only after signature and native smoke verification and only when the permanent key is available.
4. For each later release, increment both `expo.version` and `expo.android.versionCode`, use the same signing key, and run the workflow. Installed permanently signed apps offer the new download; Android requires user approval to install it. The updater never downloads from unknown repositories and never forces an update while working.
5. Without configured secrets, the workflow creates a personal test APK artifact only. It will not publish a misleading update.

### Android release verification — emulator recovery

The Android 2.6.0 verification run successfully installed v2.5.0 and upgraded it in place to the signed v2.6.0 APK, but the fresh emulator showed a Pixel Launcher application-not-responding dialog over CYIENT Connect. The smoke workflow now allows Android services to settle after boot, checks the current UI hierarchy, and retries only when that precise system-launcher dialog is detected (at most twice). It still requires the installed version, CYIENT Connect's own sign-in screen, and password recovery screen to pass. The app's crash or ANR is not ignored. Emulator diagnostics are attached for investigation. The release remains gated on successful native smoke verification; do not publish separately or rotate the permanent signing key to bypass a failure.

### Expo account setup – owner atchyuth-9668

The configured Expo owner is `atchyuth-9668`. The GitHub signed APK is still the live pilot distribution, and no new signing certificate is created. The Expo project has been created and linked in source; an EAS Build or push delivery has not been verified.

1. The existing source is linked to [CYIENT Connect](https://expo.dev/accounts/atchyuth-9668/projects/cyient-connect), owned by `atchyuth-9668`, with the matching slug `cyient-connect`.
2. Expo issued project UUID `ae07035d-8400-4a7e-a6a3-18b4dbe8a007`. It is stored in `app.json` as `extra.eas.projectId`; `app.config.js` validates it and allows an explicit environment override for a separate project. Keep the existing `com.cyientconnect.mobile.pilot` package for in-place upgrades. Expo's GitHub integration is connected only to CYIENT-CONNECT with base directory `/mobile`. The native `expo-updates` dependency and optional signed-pilot configuration now target `pilot-qa` with runtime `cyient-pilot-<app version>`. This is source preparation, not an active OTA rollout. Before distribution, increment the version and version code for a native APK, build with the existing signing key and verify update compatibility and rollback on an Android device. Keep the ordinary APK path opted out until testing passes. The opt-in checks the public backend configuration against the approved pilot values; do not publish to the QA channel using staging or mismatched environment variables. Keep JS-only updates on the identical runtime, and bump the app version for native changes. EAS project environment/publishing credentials and update delivery remain unverified.
3. For Android notifications, configure Firebase Android for `com.cyientconnect.mobile.pilot`. Configure its Google Services JSON file through the private build environment (`GOOGLE_SERVICES_JSON` path) and the FCM v1 service account credentials through the Expo dashboard. Do not commit private credentials or service account keys.
4. The optional `signed-pilot` EAS profile requires local Android credentials using the **existing permanent pilot signing key**. Store the credentials configuration securely outside version control. Do not let EAS generate a replacement key for the installed app. GitHub Actions remains the release path until EAS signing and upgrade compatibility are verified.
5. Test token registration, opt out and push dispatch with test accounts and physical devices before enabling production notifications. Native push, EAS build, and store distribution are not enabled merely by setting the owner.

### 2.7.0 visual redesign
Web executive overview and service desk now emphasize operational metrics, real activity data, approval queues and compact ticket cards. Android punch view, recorded-day calendar, duration ring and timeline use the existing scoped attendance response, including its 30-record history limit. Unrecorded days are not treated as absent. Android release remains subject to permanent signing, emulator upgrade and launch/recovery tests.
