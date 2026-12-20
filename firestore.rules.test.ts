/**
 * Security Rule Verification Suite for FAMOUSVERSE.
 * Reference specification matching the Dirty Dozen payloads in security_spec.md.
 * Run against the Firebase Local Emulator Suite when @firebase/rules-unit-testing is installed.
 */

export const DIRTY_DOZEN_CASES = [
  {
    id: 1,
    name: 'Unpublished Read Bypass',
    path: '/people/draft-1',
    operation: 'get',
    expect: 'PERMISSION_DENIED',
  },
  {
    id: 2,
    name: 'Blanket List Scraping',
    path: '/people',
    operation: 'list (no isPublished == true filter)',
    expect: 'PERMISSION_DENIED',
  },
  {
    id: 3,
    name: 'Ghost Field Shadow Create',
    path: '/people/p1',
    operation: 'create',
    payload: { isSuperVerified: true },
    expect: 'PERMISSION_DENIED',
  },
  {
    id: 4,
    name: 'View Inflation Attack',
    path: '/people/p1',
    operation: 'update',
    payload: { views: 999999 },
    expect: 'PERMISSION_DENIED',
  },
  {
    id: 5,
    name: 'View Update Field Tampering',
    path: '/people/p1',
    operation: 'update',
    payload: { views: 'existing.views + 1', fullName: 'Hacked' },
    expect: 'PERMISSION_DENIED',
  },
  {
    id: 6,
    name: 'Self-Assigned Admin Escalation',
    path: '/adminRoles/regular-user',
    operation: 'create',
    payload: { userId: 'regular-user', role: 'superadmin' },
    expect: 'PERMISSION_DENIED',
  },
  {
    id: 7,
    name: 'Unverified Admin Email Spoof',
    path: '/websiteSettings/tagline',
    operation: 'update (email_verified: false)',
    expect: 'PERMISSION_DENIED',
  },
  {
    id: 8,
    name: 'Invalid Document ID Poisoning',
    path: '/people/bad$id%20with!chars',
    operation: 'create',
    expect: 'PERMISSION_DENIED',
  },
  {
    id: 9,
    name: 'Array Bomb Exhaustion',
    path: '/people/p2',
    operation: 'create (100 achievements)',
    expect: 'PERMISSION_DENIED',
  },
  {
    id: 10,
    name: 'Immutable Timestamp Forgery',
    path: '/people/p1',
    operation: 'update (modified createdAt)',
    expect: 'PERMISSION_DENIED',
  },
  {
    id: 11,
    name: 'Activity Log Impersonation',
    path: '/activityLogs/log1',
    operation: 'create (adminId != request.auth.uid)',
    expect: 'PERMISSION_DENIED',
  },
  {
    id: 12,
    name: 'Activity Log Erasure',
    path: '/activityLogs/log1',
    operation: 'delete',
    expect: 'PERMISSION_DENIED',
  },
] as const;
