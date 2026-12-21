import test from 'node:test'
import assert from 'node:assert/strict'
import { ISSUE_CATEGORIES, isIssueCategory, issueCategoryLabel } from '../src/lib/issue-categories.ts'

test('issue categories follow the six requested choices in order', () => {
  assert.deepEqual(ISSUE_CATEGORIES.map(c => c.label), [
    'Kits', 'System Issues', 'Equipment/System Damage', 'Infrastructure', 'Safety', 'Others',
  ])
  assert.equal(new Set(ISSUE_CATEGORIES.map(c => c.value)).size, 6)
  for (const c of ISSUE_CATEGORIES) {
    assert.equal(isIssueCategory(c.value), true)
    assert.equal(issueCategoryLabel(c.value), c.label)
  }
})

test('submission validation rejects missing or unrecognized categories', () => {
  for (const value of ['', 'bad', null, undefined, 1]) assert.equal(isIssueCategory(value), false)
})

test('existing stored category values retain readable labels; legacy values are preserved', () => {
  assert.equal(issueCategoryLabel('equipment'), 'Equipment/System Damage')
  assert.equal(issueCategoryLabel('other'), 'Others')
  assert.equal(issueCategoryLabel('legacy category'), 'legacy category')
})
