# FAMOUSVERSE Security Specification

## 1. Data Invariants
1. Public readers (`request.auth == null` or non-admin signed-in users) can only `get` or `list` documents in `/people/{personId}` where `resource.data.isPublished == true`.
2. Unpublished (`isPublished == false`) profiles are strictly visible only to verified administrators (`isAdmin()`).
3. Public popup view counting can only update the single `views` field on a published profile by exactly `+1` (`incoming().views == existing().views + 1`).
4. Admin privileges require `request.auth.token.email_verified == true` AND either the bootstrapped owner email (`riadkhan75555555@gmail.com`) or a valid role document in `/adminRoles/{request.auth.uid}`.
5. Non-admins cannot read `/adminRoles` documents belonging to other users, cannot self-assign roles, cannot edit `/websiteSettings`, and cannot read or write `/activityLogs`.
6. All document IDs match `^[a-zA-Z0-9_\-]+$` and stay within 128 characters. All strings and arrays have strict volumetric caps.
7. `createdAt` is immutable on `/people` and `/activityLogs`; `createdAt`/`updatedAt` must equal `request.time` on creation/admin update.
8. `/activityLogs` entries are append-only by admins (`allow update, delete: if false`) and must record `adminId == request.auth.uid`.

## 2. The "Dirty Dozen" Attack Payloads
1. **Unpublished Read Bypass**: Anonymous `get` on `/people/draft-1` where `isPublished == false` -> DENIED.
2. **Blanket List Scraping**: Anonymous `list` on `/people` without filtering `isPublished == true` -> DENIED.
3. **Ghost Field Shadow Create**: Admin `create` on `/people/p1` with extra key `{ "isSuperVerified": true }` -> DENIED.
4. **View Inflation Attack**: Public `update` on `/people/p1` setting `views: 999999` (delta != +1) -> DENIED.
5. **View Update Field Tampering**: Public `update` on `/people/p1` changing both `views: existing.views + 1` and `fullName: "Hacked"` -> DENIED.
6. **Self-Assigned Admin Escalation**: Regular signed-in user `create` on `/adminRoles/{ownUid}` with `{ "userId": ownUid, "role": "superadmin" }` -> DENIED.
7. **Unverified Admin Email Spoof**: User with email `riadkhan75555555@gmail.com` and `email_verified: false` writing to `/websiteSettings/tagline` -> DENIED.
8. **Invalid Document ID Poisoning**: Admin `create` on `/people/bad$id%20with!chars` -> DENIED.
9. **Array Bomb Exhaustion**: Admin `create` on `/people/p2` with `achievements` containing 100 items -> DENIED.
10. **Immutable Timestamp Forgery**: Admin `update` on `/people/p1` altering `createdAt` -> DENIED.
11. **Activity Log Impersonation**: Admin `create` on `/activityLogs/log1` with `adminId: "someone-else"` -> DENIED.
12. **Activity Log Erasure**: Admin `delete` on `/activityLogs/log1` -> DENIED.
