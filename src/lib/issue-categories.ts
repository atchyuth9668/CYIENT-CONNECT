// Stable stored values keep previously reported equipment/other issues readable.
export const ISSUE_CATEGORIES = [
  { value: 'kits', label: 'Kits' },
  { value: 'system_issues', label: 'System Issues' },
  { value: 'equipment', label: 'Equipment/System Damage' },
  { value: 'infrastructure', label: 'Infrastructure' },
  { value: 'safety', label: 'Safety' },
  { value: 'other', label: 'Others' },
] as const

export type IssueCategory = typeof ISSUE_CATEGORIES[number]['value']

export function isIssueCategory(value: unknown): value is IssueCategory {
  return ISSUE_CATEGORIES.some(category => category.value === value)
}

export function issueCategoryLabel(value: string): string {
  // Unknown historical categories remain readable rather than being discarded.
  return ISSUE_CATEGORIES.find(category => category.value === value)?.label ?? value
}
