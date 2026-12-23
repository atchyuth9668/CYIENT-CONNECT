import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Existing source debt remains visible as warnings; keep all other errors blocking CI.
  { files: ["src/actions/reports.ts", "src/actions/trainer-history.ts", "src/app/dashboard/leave/page.tsx", "src/app/dashboard/roster/page.tsx", "src/components/admin-directory.tsx", "src/lib/offline.ts"], rules: { "@typescript-eslint/no-explicit-any": "warn" } },
  { files: ["src/app/dashboard/issues/page.tsx", "src/app/dashboard/notifications/page.tsx", "src/app/dashboard/reports/page.tsx", "src/app/dashboard/roster/analytics/legacy/page.tsx", "src/app/dashboard/roster/analytics/page.tsx", "src/app/dashboard/roster/page.tsx", "src/app/dashboard/schools/*/page.tsx", "src/app/dashboard/service-providers/page.tsx", "src/app/dashboard/students/legacy/page.tsx", "src/app/dashboard/students/page.tsx", "src/app/login/page.tsx", "src/app/reset-password/page.tsx", "src/components/admin-attendance-workspace.tsx", "src/components/admin-directory.tsx", "src/components/admin-student-directory.tsx", "src/components/admin-trainer-attendance.tsx", "src/components/overview-dashboard.tsx", "src/components/trainer-check-in.tsx"], rules: { "react-hooks/set-state-in-effect": "warn" } },
  { files: ["src/components/admin-attendance-workspace.tsx"], rules: { "react-hooks/immutability": "warn" } },
  { files: ["tests/**"], rules: { "react-hooks/rules-of-hooks": "off" } }, // synthetic hook fixtures only
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "mobile/**",
    "next-env.d.ts",
  ]),
]);

export default eslintConfig;
