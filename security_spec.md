# Security Specification — Firebase Private Terminal & License Registry

## 1. Data Invariants
1. **Default Deny**: Every undocumented Firestore path is denied (`match /{document=**} { allow read, write: if false; }`).
2. **Admin Exclusivity**: Only a verified Firebase user matching the bootstrapped owner email (`sungfisio@gmail.com` with `request.auth.token.email_verified == true`) can create, list, revoke, reset devices, or delete license records and terminal audit logs.
3. **PII Isolation**: License documents contain `ownerEmail` and optional `ownerPhone`. Unauthenticated users and other buyers cannot read or list another buyer's license. A verified signed-in buyer may only `get` their own license document when `existing().ownerEmail == request.auth.token.email`.
4. **Immutable Ownership & Creation Time**: `adminUid`, `licenseKey`, and `createdAt` are immutable after document creation.
5. **Temporal Integrity**: `createdAt` and `updatedAt` MUST equal `request.time` (`serverTimestamp()`).
6. **Strict Schema & Size Guards**: Every string field enforces `.size()` bounds and regex patterns matching `firebase-blueprint.json`, and `boundDeviceIds` is strictly bounded (`<= 10`).
7. **Terminal Audit Immutability**: `/terminalLogs/{logId}` is append-only for verified admin; updates and deletes are strictly forbidden.
8. **User Session Isolation**: `/users/{userId}` holds verified Gmail user identity and `activeSessionId` for single-active-session enforcement. Only the verified owner (`userId == request.auth.uid && email_verified == true`) or Admin can read it; listing `/users` is restricted to Admin. Subscription tier/quotas are never client-writable here.
9. **Master Gate & Owner-Only Thesis Sync**: `/users/{userId}/projects/{projectId}` requires the parent `/users/{userId}` document to exist on creation, enforces `ownerUid == userId == request.auth.uid`, keeps `id`, `ownerUid`, and `createdAt` immutable, and enforces `resource.data.ownerUid == request.auth.uid` on `list` with zero `get()`/`exists()` reads.
10. **Bounded Sub-Arrays & Server Timestamps**: `chapters` map keys (`<= 12`), `references` (`<= 200`), and `keywords` (`<= 20`) are strictly bounded, and `createdAt`/`updatedAt` must match `request.time`.
11. **Customer Order Intake & PII Isolation**: `/orders/{orderId}` accepts `create`-only submissions with strict schema bounds, `status == 'pending'`, no `issuedLicenseKey`, optional verified `buyerUid == request.auth.uid`, and `request.time` timestamps. Reading, listing, updating (issuing licenses or changing status), and deleting orders are strictly restricted to the verified Admin (`sungfisio@gmail.com`).

## 2. The "Dirty Dozen" Adversarial Payloads (Must All Return PERMISSION_DENIED)
1. **Unauthenticated Read/List**: Anonymous request to `get` or `list` `/licenses` or `/orders`.
2. **Unauthenticated Write**: Anonymous request to `create` `/licenses/AD-FAKE-1234` or `update` `/orders/ORD-1`.
3. **Email Spoofing Attack**: Signed-in user with `email: "sungfisio@gmail.com"` but `email_verified: false`.
4. **Non-Admin Buyer Listing All Licenses or Orders**: Signed-in verified user `buyer@kampus.ac.id` calling `getDocs(collection(db, 'licenses'))` or `getDocs(collection(db, 'orders'))`.
5. **Non-Admin Reading Someone Else's License or Order**: `buyer2@kampus.ac.id` calling `getDoc` on another customer's `/licenses` or `/orders` document.
6. **Shadow / Ghost Field Injection**: Admin or attacker creating a license or order with an extra undocumented field `"isSuperBypass": true`.
7. **Identity & State Spoofing on Create**: Creating a license with spoofed `adminUid`, or creating an order with `status: "license_issued"`, `issuedLicenseKey: "AD-VIP..."`, or spoofed `buyerUid`.
8. **Timestamp Forgery**: Creating a license, order, or log with a client-supplied `createdAt` string instead of `request.time` (`serverTimestamp()`).
9. **ID Poisoning / Resource Exhaustion**: Writing to `/licenses/<2000-char-id>` or `/orders/<2000-char-id>`, or setting `notes` to a 50KB string.
10. **Unbounded Array Attack**: Setting `boundDeviceIds` to an array of 50 elements or non-string items `[123, 456]`.
11. **Immutability Bypass on Update**: Updating `createdAt`, `licenseKey`, or `adminUid` on an existing license, or mutating `orderId` / `createdAt` on an order.
12. **Audit Log Tampering**: Attempting to `update` or `delete` an existing document in `/terminalLogs/{logId}`.
