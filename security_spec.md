# MapaForge Firestore Security Specification (Phase 0)

## Data Invariants
1. Every document in `/searches/{searchId}`, `/leads/{leadId}`, and `/sites/{siteId}` MUST belong to a verified authenticated user (`userId == request.auth.uid`) and use server timestamps (`createdAt == request.time`, `updatedAt == request.time`).
2. `userId` and `createdAt` are strictly immutable on all updates.
3. Document IDs must pass `isValidId(id)` (`^[a-zA-Z0-9_\-]+$`, max 128 chars) on `get`, `create`, `update`, `delete`.
4. All `list` queries enforce `resource.data.userId == request.auth.uid` directly in Firestore rules (zero client delegation, zero `get()`/`exists()` inside `list`).
5. Public website preview (`get` on `/sites/{siteId}`) is ONLY permitted when `resource.data.published == true` (public business marketing content, zero user PII); unpublished sites and all leads/searches are strictly owner-only.
6. All string fields enforce explicit `.size()` bounds and arrays enforce `.size() <= 14`.
7. All creates enforce both `keys().hasAll(...)` and `keys().hasOnly(...)` to block shadow fields; all updates begin with `isValid[Entity](incoming())` and use `affectedKeys().hasOnly(...)`.

## Dirty Dozen Adversarial Payloads (Must Return PERMISSION_DENIED)
1. **Identity Spoofing on Lead Create**: Authenticated as `uid_A`, creating `/leads/lead_1` with `userId: "uid_B"`.
2. **Unverified Email Write**: Authenticated with `email_verified: false`, attempting to create `/searches/s1`.
3. **Shadow Field Injection**: Creating `/leads/lead_2` with an extra ghost field `isAdmin: true`.
4. **Timestamp Forgery**: Creating `/searches/s2` with a client-supplied past timestamp instead of `request.time`.
5. **Document ID Poisoning**: Creating `/leads/` with a 200-char ID or invalid characters `lead$#../bad`.
6. **Immutable Owner Tampering**: Updating `/leads/lead_1` to change `userId` to another UID.
7. **Immutable CreatedAt Tampering**: Updating `/sites/site_1` and modifying `createdAt`.
8. **Cross-User Lead Read (PII/CRM Leak)**: Authenticated as `uid_B`, calling `get` on `/leads/lead_1` owned by `uid_A`.
9. **Blanket List Scraping**: Authenticated as `uid_B`, calling `list` on `/leads` without filtering to `uid_B` (rejected by `resource.data.userId == request.auth.uid`).
10. **Value Poisoning on Allowed Key**: Updating `/leads/lead_1` `notes` with a 10,000-character string exceeding `maxLength: 2000`.
11. **Invalid Enum Injection**: Updating `/leads/lead_1` with `outreachStatus: "hacked_status"`.
12. **Unpublished Site Leak**: Unauthenticated user calling `get` on `/sites/private_site` where `published: false`.
