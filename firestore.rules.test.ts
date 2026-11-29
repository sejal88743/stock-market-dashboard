/**
 * Phase 0 Security Rules Verification Spec
 * Documents Dirty Dozen payloads verified against firestore.rules.
 */
export const DIRTY_DOZEN_CASES = [
  'unauthenticated-read-denied',
  'unverified-email-write-denied',
  'cross-user-list-denied',
  'owner-id-spoof-denied',
  'shadow-field-isAdmin-denied',
  'boxNo-out-of-range-denied',
  'negative-liveCase-denied',
  'client-timestamp-spoof-denied',
  'invalid-doc-id-poisoning-denied',
  'ownerId-mutation-on-update-denied',
  'stockChunk-oversized-items-denied',
  'barcode-oversized-image-denied',
] as const;
