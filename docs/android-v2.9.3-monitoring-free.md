# Android 2.9.3 pilot release without Sentry

Owner approved publishing an Android pilot update with production Sentry monitoring disabled. The monitoring candidate is excluded entirely: this branch builds from the 2.9.2 baseline with the tested mobile dependency hardening changes (minimatch, css-select and node-forge overrides). No Sentry SDK is present in the lockfile or Expo configuration. The release build checks the exact APK for Sentry native classes, SDK entries and ingestion destination before a permanent signed artifact is accepted.

The version is 2.9.3, Android versionCode 15, using the same application ID and existing permanent signing certificate. The update must pass quality checks, emulator in-place upgrade from public 2.9.2, sign-in/recovery UI and synthetic framework crash restart without actual user data. Publication uses the exact verified artifact and checksum, never rebuilds. No production database or web deployment changes are made.

This is a pilot update, not certification of full enterprise rollout. Strict third-party monitoring privacy, the extended staging load run, independent penetration test, approved off-site backup and physical-device acceptance remain pending.
