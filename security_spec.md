# Security Specification (Phase 0)

## Data Invariants
1. Every document under `/users/{userId}` MUST have `ownerId == request.auth.uid == userId` and `request.auth.token.email_verified == true`.
2. `ownerId` is immutable after document creation (`incoming().ownerId == existing().ownerId`).
3. All document IDs (`userId`, `metaId`, `chunkId`, `entryDocId`, `mappingDocId`) must match `^[a-zA-Z0-9_\-]+$` and be at most 128 characters.
4. `updatedAt` must always equal `request.time` on both `create` and `update`.
5. `LiveEntry.boxNo` is strictly bounded as an integer between `1` and `1000`.
6. `StockChunk.items` is bounded to at most `150` items per document (`size() <= 150`) and validated as a list of maps.
7. No shadow/ghost fields are allowed (`keys().hasOnly(...)` on create and `affectedKeys().hasOnly(...)` on update).

## Dirty Dozen Adversarial Payloads (Must Return PERMISSION_DENIED)
1. Unauthenticated read or write on `/users/{userId}/liveEntries/{id}`.
2. Unverified email (`email_verified: false`) writing to `/users/{userId}/liveEntries/{id}`.
3. Cross-user access: User B (`uid_b`) reading or listing `/users/uid_a/liveEntries`.
4. Identity spoofing: User A creating a `LiveEntry` under `/users/uid_a/liveEntries/e1` with `ownerId: "uid_b"`.
5. Ghost/shadow field injection: Sending `{ ..., isAdmin: true }` in `ReportMeta`, `StockChunk`, `LiveEntry`, or `BarcodeMapping`.
6. Box number out of bounds: `boxNo: 0` or `boxNo: 1001` or `boxNo: "1"` (wrong type).
7. Negative stock values: `liveCase: -5`, `livePsc: -1`, or `liveUnits: -10`.
8. Client timestamp spoofing: Passing a hardcoded `Date` instead of `request.time` for `updatedAt`.
9. Path ID poisoning: Using a 200-char or slash/special-char doc ID.
10. Owner mutation on update: Trying to change `ownerId` during `updateDoc`.
11. Resource exhaustion on `StockChunk.items`: Sending `items` array with 151+ elements or non-map first element.
12. Oversized image/string payload: Sending `imageDataUrl` > 200,000 bytes or `productName` > 300 chars.
