# SmartKhata AI — Firestore Security Specification (Phase 0 TDD)

## 1. Core Data Invariants
1. **Strict Business-Level Isolation**: Every business document and every subcollection document (`transactions`, `customers`, `khataEntries`, `invoices`, `invoiceItems`, `products`, `stockMovements`, `salesPredictions`, `subscriptions`, `notifications`, `auditLogs`) MUST carry `ownerUid == request.auth.uid`.
2. **Verified Email Gate**: All authenticated writes require `request.auth != null && request.auth.token.email_verified == true`.
3. **Master Gate Parent Check**: Creating any subcollection record under `/businesses/{businessId}/...` verifies via `get()` that `/businesses/{businessId}` exists and belongs to `request.auth.uid`.
4. **Immutable Ownership & Timestamps**: `ownerUid`, `businessId`, and `createdAt` cannot be modified after creation. All `createdAt` and `updatedAt` timestamps must equal `request.time`.
5. **Financial Input Integrity**: Transaction amounts, Khata entry amounts, invoice totals, and stock movement quantities must be positive finite numbers within safe bounds; inventory stock quantities and prices cannot be negative.
6. **Immutable Audit & Ledger Logs**: `auditLogs`, `stockMovements`, and `subscriptions` are append-only (`allow update, delete: if false`).
7. **Zero Client Query Trust**: Every `allow list` rule enforces `resource.data.ownerUid == request.auth.uid` (for subcollections) or `resource.data.uid == request.auth.uid` (for `/users`).

## 2. The "Dirty Dozen" Adversarial Payloads (Expected: PERMISSION_DENIED)
1. **Unauthenticated Read**: `GET /businesses/biz_1/transactions/tx_1` with `auth = null`.
2. **Unverified Email Write**: `CREATE /businesses/biz_1` with `auth.token.email_verified = false`.
3. **Cross-Tenant Read**: User B (`uid_b`) reads `GET /businesses/biz_a/transactions/tx_1` where `ownerUid = uid_a`.
4. **Cross-Tenant List**: User B (`uid_b`) queries `LIST /businesses/biz_a/customers` without matching `ownerUid`.
5. **Identity Spoofing on Create**: User B creates `/businesses/biz_b/transactions/tx_x` with `ownerUid: "uid_a"`.
6. **Shadow Field Injection**: User A creates `/businesses/biz_a/transactions/tx_1` with extra key `isAdminApproved: true`.
7. **ID Poisoning**: User A writes to `/businesses/biz_a/products/invalid!@#id_longer_than_allowed...`.
8. **Negative Financial Amount**: User A creates `/businesses/biz_a/transactions/tx_bad` with `amount: -500`.
9. **Client Timestamp Forgery**: User A creates `/businesses/biz_a/transactions/tx_time` with `createdAt: Timestamp(2020-01-01)`.
10. **Immutable Owner Mutation**: User A updates `/businesses/biz_a/products/prod_1` changing `ownerUid` to `uid_b`.
11. **Audit Log Tampering**: User A attempts `UPDATE` or `DELETE` on `/businesses/biz_a/auditLogs/log_1`.
12. **Orphaned Khata Entry**: User A creates `/businesses/biz_a/khataEntries/k_1` referencing nonexistent `customerId: "missing_cust"`.
