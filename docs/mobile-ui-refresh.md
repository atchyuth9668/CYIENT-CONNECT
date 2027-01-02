# Mobile UI refresh — candidate 2.10.0 (build 16)

This is an original CYIENT Connect design, based on the published 2.9.3 release. It uses existing CYIENT branding and an independently selected teal/slate palette. No external application's artwork, source, data, or interface was incorporated.

## Changes
- Readable light and dark themes, consistent cards and input fields, compact sign-in and navigation.
- Attendance uses real clock-in/out values, existing working-time calculation and existing punch handler; it does not change location rules or shift policy.
- Role-specific quick actions adapt to screen width and accessibility font scaling. Workspace groups retain existing route and server capability gates, with local search.
- Dashboard metrics retain existing data and destinations. Account, recovery, profile, notification, and update flows remain available.

## Acceptance gates
- Existing mobile typecheck, all unit tests, web checks, signed APK security checks and emulator in-place upgrade from 2.9.3.
- Visual acceptance on a real Android phone using authorized trainer/admin test accounts, small/large text and both themes.
- Confirm check-in/out, sessions, reports, approvals, school/trainer administration and app update navigation with authorized test accounts.

The candidate is artifact-only. Do not promote it to the public updater without explicit approval and successful acceptance. There are no database, production configuration, web deployment or dependency changes in this refresh.
