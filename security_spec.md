# THIVIFY Firestore Security Specification (Phase 0)

## 1. Data Invariants
1. **Identity Integrity**: No user can create a profile, artist, track, tip, forum thread, forum reply, forum vote, liked track, or playlist claiming another user's `uid` as `ownerId`, `authorId`, `senderId`, or `userId`.
2. **PII Isolation**: User email addresses are stored exclusively in `/users/{userId}/private/info` and are strictly unreadable and unwritable by any user other than `request.auth.uid == userId`.
3. **Public Catalog Scoping**: `artists`, `tracks`, `forumThreads`, and `tips` list queries must explicitly enforce `resource.data.visibility == 'public'` (or `senderId == request.auth.uid` for private tip history).
4. **Immutable Authorship & Timestamps**: `ownerId`, `authorId`, `senderId`, and `createdAt` cannot be modified after creation. All `createdAt` and `updatedAt` timestamps must match `request.time`.
5. **Bounded Arrays & Strings**: All string fields obey `firebase-blueprint.json` `maxLength` bounds; `Playlist.trackIds` is capped at `<= 50` entries.
6. **Master Gate & Atomicity**: Forum replies require the parent `/forumThreads/{threadId}` document to exist. Thread `voteCount` changes require an atomic vote document creation or deletion under `/forumThreads/{threadId}/votes/{request.auth.uid}`.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Shadow Field Injection on Track**: `{ ownerId: uid, ..., isFeatured: true, payoutVerified: true }` -> `PERMISSION_DENIED` (`hasOnly` rejects extra keys).
2. **Identity Spoofing on Tip**: `{ senderId: "victim_uid", amountCents: 500, ... }` -> `PERMISSION_DENIED` (`senderId != request.auth.uid`).
3. **Negative / Overflow Tip Amount**: `{ senderId: uid, amountCents: -5000, ... }` -> `PERMISSION_DENIED` (`amountCents < 100`).
4. **PII Read Leak**: Authenticated user B tries `get(/users/userA/private/info)` -> `PERMISSION_DENIED`.
5. **Unverified Email Write**: User with `email_verified: false` tries to publish an Artist profile -> `PERMISSION_DENIED`.
6. **Path ID Poisoning**: Creating `/tracks/${"a".repeat(200)}` -> `PERMISSION_DENIED` (`isValidId` rejects > 128 chars).
7. **Timestamp Forgery**: Creating a forum thread with `createdAt: Timestamp(2020-01-01)` -> `PERMISSION_DENIED` (`createdAt != request.time`).
8. **Immutable Owner Tampering**: Updating an Artist doc with `{ ownerId: "attacker_uid" }` -> `PERMISSION_DENIED`.
9. **Unbounded Playlist Array**: Updating a Playlist with 51 track IDs -> `PERMISSION_DENIED` (`trackIds.size() > 50`).
10. **Fake Vote Counter Manipulation**: Updating `/forumThreads/{id}` `voteCount` without writing `/votes/{uid}` in the same batch -> `PERMISSION_DENIED` (`existsAfter` check fails).
11. **Orphan Forum Reply**: Creating `/forumThreads/nonexistent/replies/r1` -> `PERMISSION_DENIED` (`exists` parent check fails).
12. **Blanket Playlist Scraping**: User B runs `list` on `/playlists` without `where('ownerId', '==', userB.uid)` -> `PERMISSION_DENIED`.
