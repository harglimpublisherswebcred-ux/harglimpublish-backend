# Harglim Publishers backend production-readiness report

27 November 2026 · Final backend synchronization

The 7 December follow-up records the completed rebase, the stabilization changes and the current deployment gates. [Backend production stabilization](backend-production-stabilization.md)

**Release decision: hold promotion.** The backend candidate is based on `99ab2260bdf67e93261cacfb342d47ca30f2867d` plus the working tree. No release commit has been cut from that tree. The latest frontend report identifies `a27a2a1cbead66836a63b5a35879f5fcc98e7e1b` plus its working tree and reports 208 passing unit tests, ESLint, TypeScript, a Next.js production build and 26 targeted browser and anonymous integration checks.

## Release freeze

The candidate retains the compatibility routes. The freeze review covered 78 changed paths. The seven previously untracked paths are referenced documentation, the publishing terms version model, and the book language utility. The scan found no private keys, provider tokens, credential-bearing URIs, complete JWTs, debugger statements, or temporary paths in the candidate. Logs and test artifacts remain ignored. The Git index remains unchanged pending approval.

OpenAPI SHA-256 is `bbab85822f9947d54699c304521ced794465c04cfc7f06ccc537225d535acbb8`. Generated Postman SHA-256 is `5ff48f0249e23bc79b753a2ae5e9ef25ea5f74dcc72851be98987be528238785`. The reviewed path-and-content fingerprint is `87cb4d9761a7cd15820d04f770c4ff89ee9e2c3494f00b3648b04c41413cb18a`, excluding this report to allow the final verification and approval status to be recorded. The generated Postman collection represents the same operation inventory, public authentication, optional idempotency headers, paginated requests, and multipart inputs.

The local Node 24.22.1 production-mode smoke used a disposable MongoDB replica set and fake provider configuration. It confirmed a committed database transaction, all 14 application indexes and the terms-version primary key, HTTP 200 readiness, HTTP 204 preflight, HTTP 429 with `Retry-After`, and clean process exit after invoking the shutdown handler.

The exact candidate passed 45 Jest suites and 355 tests on Node 24.22.1. Jest force-exited a worker during parallel test teardown after the assertions passed. The focused notification run passed all three tests with open-handle detection and reported no open handles. The production-mode shutdown smoke exited with code zero. Backend lint passed. The route comparison matched 220 mounted operations, 220 Postman requests and 182 OpenAPI paths.

The production-only dependency audit found zero advisories. The full audit found 17 development-only findings (13 moderate, four high). The production build should use the frozen lockfile with `npm ci --omit=dev` and start via `npm start`. Keep the complete dev dependency tree confined to the build and test environment that needs it.

### Render configuration and provider gates

There is no Render Blueprint or Node pin in this checkout, and the workspace has no authorized Render dashboard connection or staging environment supplied. Render's Node default varies by service creation date. Pin the Node version verified in staging and confirm the dashboard's build command, start command, readiness path, instance count and shutdown delay. [Render Node versions](https://render.com/docs/node-version) · [Render health checks](https://render.com/docs/health-checks) · [Render deployment and shutdown](https://render.com/docs/deploys)

| Setting | Confirmed evidence | Missing or unverified |
| --- | --- | --- |
| `NODE_VERSION`, `NODE_ENV`, `PORT` | Node 24.22.1 was available locally. The app consumes the platform port and enforces startup settings in production mode. | Actual deployed runtime, dashboard build/start commands and staging runtime pin. |
| `MONGODB_URI`, pool settings | Public readiness reported MongoDB connected. The candidate uses MongoDB sessions for payments, inventory and settlements. | Read-only target MongoDB connection, topology and transaction support on the target. Test writes belong on a disposable staging replica set. |
| `JWT_SECRET`, expiry settings | Local role, token rotation and invalidation tests passed. | Confirm distinct staging and production secret configuration and token lifetimes in the deployment account. |
| `CORS_ORIGINS`, `TRUST_PROXY_HOPS`, rate limits | The production site preflight returned 204, allowed `Idempotency-Key` and exposed request ID, retry and rate-limit headers. | Exact staging frontend origin, actual proxy chain, hosted 429 behavior and client recovery. |
| `MERCHANT_UPI_ID`, `MERCHANT_NAME`, optional `MERCHANT_CODE`, QR expiry | Local payment tests used a disposable merchant identity. | Approved staging merchant, hosted QR and manual UTR verification. |
| `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` | Local upload tests use provider fixtures. | Staging account and keys, book cover and author photo upload/readback. |
| `RESEND_API_KEY`, `FROM_EMAIL`, `PASSWORD_RESET_FRONTEND_URL` | Local tests check reset expiry, single use and safe provider failure. | Staging API key, verified sender, test inbox and HTTPS reset origin. Verify actual delivery. |
| `SHUTDOWN_TIMEOUT_MS`, `LOG_TO_FILE`, maintenance settings, alerting | The app has a bounded drain, readiness endpoint and structured stdout. | Render health-check configuration, shutdown delay, external log/alert destination and restart/drain evidence for the deployed instance. |

Staging also requires dedicated Reader, Author and Admin accounts and a staging API URL. No authenticated staging, hosted provider checks, or authorized target DB reads were performed. Use the existing evidence and the staging sequence below to log fresh persistence and ownership checks across all three roles.

### Target database verification and maintenance

Require a read-only account with collection read and `listIndexes` permissions for the authorized database or snapshot. Connect with `autoIndex: false` and `autoCreate: false` and use the existing planner functions in dry-run mode. Compare key order and uniqueness, sparse and partial predicates. Run legacy-data duplicate plans against the approved snapshot before enabling writes.

| Collection | Required index checks |
| --- | --- |
| Orders | Unique `orderNumber`, partial unique `(user, checkoutKey)`. |
| Manual royalty statements | Partial unique `(createdBy, requestKey)`, partial unique `replacementFor` for recorded replacements. |
| Payments | Partial unique `utr`, one successful payment per order, one active intent per order. |
| Categories | Unique `name` and `slug`. |
| Settlement claims and payouts | Unique `royaltySourceKey`, unique payout `settlement` and `payoutNumber`. |
| Users | Sparse `passwordResetToken` hash lookup. |
| Terms | Unique `(user, version)` acceptance and terms versions keyed by the collection's built-in `_id` index. |

All 14 application index checks passed locally. Every target check is pending. Apply the migration sequence only after approval. First confirm snapshot restore and run the existing category, book slug, MRP and payment-purpose planners. Classify conflicts and historical digital purchases without Library ownership for manual reconciliation. Build or verify the specific required indexes after conflicts are resolved. Keep the existing records and additive indexes during an application rollback. Use the recovery procedure below if evidence indicates a data restore is required.

Saiyara's live ISBN, physical format, page count and price were present. The public language and author photo evidence is unchanged. Target read access is needed to compare the underlying book language and author photo fields with the public projection and Cloudinary asset metadata.

The maintenance timer now runs the existing event worker in batches of up to 50 ready jobs. The previous timer only retried notifications that had already been persisted. Local coverage exercises scheduled notification processing through the maintenance entry point. Ship with one Render instance initially, with `DISABLE_MAINTENANCE_WORKER` unset. In-process jobs, event deduplication and rate-limit counters are per instance. MongoDB protects core financial writes, while simultaneous worker retries and restarts can still duplicate provider delivery or lose pending work. Render may overlap old and new instances during a deploy. Reconcile unsent notifications and pause state-changing traffic during the rollout window until that overlap and restart behavior have staging evidence. No queue or storage architecture changed.

## Deployed contract comparison

Both documents declare OpenAPI 3.1.0 and API version 1.0.0. The [deployed Swagger](https://harglimpublish-backend.onrender.com/api/docs.json) returned 179 paths and 214 operations. The [candidate Swagger](openapi.json) has 182 paths and 220 operations. An exact [machine-readable diff](backend-release-contract-diff.json) contains operation names, JSON pointers, before/after values, changed schema references, related frontend callers and the candidate Swagger SHA-256.

| Operation newly visible in local Swagger | Intent |
| --- | --- |
| `GET /api/orders/{id}` | Document the existing owner/admin order-detail handler. |
| `GET /api/admin/stats` | Document the existing alias for `GET /api/admin/analytics`. |
| `GET /api/authors/{id}/royalties/history` | Document the existing authorized sales-history path. The author dashboard uses `/api/authors/me/royalties` for current-author sales. |
| `POST /api/reviews`, `PUT /api/reviews/{id}`, `DELETE /api/reviews/{id}` | Document existing authenticated compatibility routes that share the book review handlers. |

None of the six is a new mounted route. The current frontend scan found no matching calls to those six URLs, and the local router preserves them for other clients. No operation was removed or newly marked deprecated. The exact diff lists 18 shared-controller groups, including compatibility aliases and operations with distinct path or access contexts. Keep the aliases during rollout.

| Contract difference | Frontend impact and intent |
| --- | --- |
| Seven shared operations changed parameters | Author search, private Library/Wishlist paging and filters, publisher statement date/status filters, and checkout and statement idempotency are represented explicitly. Existing pages already send the supported values. |
| Request-body declarations use the same references. Seven referenced request schemas changed. | Book, profile and review writes document the supported fields. Use `bookId` for a linked royalty line and `bookTitle` for an unlinked line. The API resolves a linked title from the stored book and computes line totals in paise. The current frontend sends both fields and can use the deployed schema during rollout. |
| 47 shared operations have direct response changes | The diff enumerates status responses, examples, and affected schema references. The candidate documents measured runtime metrics, terms and acceptance, monetary and audit data, book projections, collection paging, checkout and credential envelopes. The shared 429 definition also documents `Retry-After`. |
| Three Swagger security declarations changed | Refresh and logout document bearer authorization as optional with a refresh-token body. Number-based order tracking intentionally changes runtime behavior to owner/admin only. The tracking page preserves the number in its sign-in link. |

The fresh frontend scan found 220 API call sites across 70 pages and linked modules. The release report resolves 216 sites to 153 backend operations, one to Next.js and three to shared transports. The [action matrix](frontend-backend-action-matrix.md) contains the call-site mapping. No frontend code change was required during this backend synchronization.

## Public production observations

- Readiness returned `200 READY` with MongoDB connected. The canonical site origin received `200` on search and could read `X-Request-Id`, `Retry-After` and rate-limit headers under CORS. A localhost-origin search returned `403`. The royalty preflight returned `204` and allowed `Idempotency-Key`. The known intermittent browser search failure did not reproduce in the public sample. Its cause and capacity under traffic remain unverified.
- Saiyara's public detail shows paperback, ISBN `978-93-47657-46-7`, 227 pages, ₹299 MRP and price, and the same author ID as the public author profile. The live detail omits language. Both the populated author and its own profile return an empty photo. The local read path includes language and populates the same stored image field. The evidence points to absent source values or older deployment behavior. An authorized stored-record read is required to distinguish database state from live projection or upload persistence.
- Public publishing terms report version `2026-11-26` with enforcement disabled. Local tests provide the enabled, version-change and resubmission evidence. CMS content and acceptance need staging readback before enabling enforcement.

## Release migration and staging evidence

The existing migration planners ran against an isolated legacy fixture. The category plan found one duplicate-slug set, one duplicate-name set and one orphan reference. The book slug plan found one missing slug and two records sharing a slug, with two proposed changes. The MRP plan proposed one backfill and surfaced one price/MRP conflict. The payment-purpose plan proposed one payment and one ledger backfill and flagged one payment without an order. A before/after comparison showed no fixture documents changed. These findings describe the fixtures. Target index presence and duplicate counts are unverified.

Before promotion, provision an isolated staging replica set and a staging frontend with its exact origin in `CORS_ORIGINS`. Use test Reader, Author and Admin accounts, a test merchant, a verified Resend staging sender and inbox, a dedicated Cloudinary configuration, and staging log and alert destinations. The workspace supplied no authorized connected staging target or administrator for these checks.

1. Record the final backend and frontend commit SHAs and save a restorable database snapshot. Inspect target indexes and duplicate groups before building unique indexes. Review the dry runs against an authorized snapshot for categories, slugs, MRP and payment purpose. Review candidate historical digital purchases without Library ownership separately. Approve any historical backfill against verified orders and authoritative edition data.
2. Verify recovery email delivery and single use, checkout and UTR, one confirmed payment and one digital Library entry per book, and authorized order tracking, fulfillment and invalid transitions.
3. Verify author terms, update the version and resubmit using controlled CMS records. As Admin, test the book image readback and publisher statement create, same-key replay, conflict, void and linked correction. Compare author sales royalties, analytics, payouts and settlements before and after the manual writes.
4. Verify the deployed proxy and allowed origin, request IDs, rate-limit and retry headers, error monitoring, audited staging traffic, and the authenticated role matrix. Apply the rollout and rollback plan below after sign-off.

## Local implementation evidence

Manual royalties passed the local admin-to-author workflow. The admin saved a publisher statement, read it back, and safely retried the submission. The correct author could see it under **Publisher Statements**. Automatic sales royalties, analytics, settlements, and payout totals remained unchanged. The complete backend and frontend unit suites passed. Release approval still requires authenticated staging checks and verification of the deployed database and providers.

## Manual royalties

| Action | Connection | Evidence |
| --- | --- | --- |
| Find an author | `GET /api/admin/users?role=author&search=…&page=1&limit=25` | The frontend searches by name or email and can navigate multiple pages. The submitted value is the author user ID. |
| Choose a linked book | `GET /api/admin/books?author=<id>&page=1&limit=100` | The frontend follows catalogue pagination. The server independently checks that each linked book belongs to the selected author. |
| Save and read back | `POST /api/admin/manual-royalties`, then `GET /api/admin/manual-royalties/{id}` | The local frontend request helper submitted the author, linked book ID, ₹25.50 rate and four units. The database stored the book title and server-calculated ₹102.00. The helper confirmed record ID, author, status and lines. |
| Retry a write | Same POST, body and `Idempotency-Key` | The same request returns the original statement. A changed payload returns `409 MANUAL_ROYALTY_IDEMPOTENCY_CONFLICT`. Database uniqueness protects concurrent requests. |
| View Publisher Statements | `GET /api/authors/me/manual-royalties` | The owner saw ₹102.00. Another author received an empty list even when supplying the owner's ID in the query. The endpoint sends `Cache-Control: no-store` and applies the existing dashboard entitlement policy. |
| Find or void a record | `GET /api/admin/manual-royalties`, `POST /api/admin/manual-royalties/{id}/void` | Admins can filter and page through statements. A void remains available to admins and disappears from the author's active list. |
| Replace a voided record | POST with `replacementFor` | The replacement links to the original record. The author sees the recorded replacement. A second active replacement is rejected. |

The local integration captured automatic royalties, analytics, payout totals, and settlements for a paid sale before writing the manual statement and compared them after creation, voiding, and replacement. The amounts and records matched. The author UI uses individual data sources for publisher statements, sales royalty CSV, and payout history. The frontend workflow proof used the actual request helpers against Express and disposable MongoDB. [Integration tests](../tests/sprint12.integration.test.js) · [Admin form](../../Hargilm_publishers/app/admin/royalties/page.tsx) · [Author Royalties page](../../Hargilm_publishers/app/author/royalties/page.tsx)

## Architecture and integration

The runtime route comparison found 220 distinct API and health operations, all covered by local OpenAPI. The developer portal and two Swagger routes are platform endpoints. The [frontend action matrix](frontend-backend-action-matrix.md) maps 220 network call sites to 153 backend operations, one Next.js route, and shared transport functions. Route matching establishes request wiring. The individual workflow results below describe runtime evidence.

| Domain | Canonical implementation and local result | Deployed verification |
| --- | --- | --- |
| Auth and roles | `authService`, `authRepository`, `AuthSession`, and auth middleware enforce active accounts and credential version checks. Refresh rotation is single-use. Password changes and resets invalidate prior credentials. | Validate Reader, Author, Admin, disabled accounts and existing sessions with staging identities. |
| Password recovery | Existing forgot/reset endpoints call Resend. Accounts receive the same public response. Tokens are hashed, expire after 10 minutes and are single-use. Network and per-account throttles apply. Provider failures clear the matching token. Mocked delivery, failure and reset concurrency passed. | Set `RESEND_API_KEY`, a verified `FROM_EMAIL`, and the HTTPS `PASSWORD_RESET_FRONTEND_URL`. Verify real delivery through production-like staging and log redaction. |
| Authors, books, categories | Public author reads exclude disabled accounts. Author and admin searches are bounded. Catalogue and selector queries page by author. Canonical category IDs, ISBN, language, formats, page count, MRP and author image handling remain in existing services. | Review Saiyara and legacy category references with authorized access. Earlier public responses did not provide a usable author image or language for Saiyara. No values were inferred. |
| Editorial and terms | `publishingTermsService` owns versions and acceptance. The frontend accepts disabled terms with nullable metadata. Existing editor actions and aliases remain available. The same approval method updates the linked book and request within a transaction. Local tests exercise terms acceptance, version changes and manuscript resubmission. | Run acceptance against approved production-like CMS content with the flag enabled. Verify the rollout state before changing the flag on Render. |
| Checkout and payments | `orderPaymentBridgeService` and `paymentService` own order creation, inventory reservation, manual UPI, UTR submission and verification. Checkout snapshots the supplied contact and delivery fields, prices published items in paise from MRP, and supports owner-scoped retries. Replaying a request avoids duplicate reservations or payment intents. | Verify QR generation with the authorized merchant, UTR submission, approval, rejection and duplicate replay across browser sessions. |
| Order status and courier | Paid orders enter `PROCESSING`. Valid fulfillment advances to `SHIPPED` and `DELIVERED`. The cancellation path handles unpaid orders. `shipmentService` maintains the lifecycle and history. Tests cover owner access, courier correction, a repeated correction and invalid tracking URLs. | Verify authenticated buyer tracking and multiple administrators using the same shipment. |
| Library and wishlist | Existing user routes return a bounded `data` array and pagination metadata. Results support title search, format and stable sorting. The database preserves legacy arrays and uses atomic membership updates for the wishlist. Payment approval adds purchased ebooks and audiobooks to the existing Library in the same transaction as verification and stock deduction. Order lines retain the purchased format. Idempotent replay adds no duplicate ownership. | Confirm older accounts with large collections and book formats using authorized fixtures. |
| Admin metrics | The existing admin-only endpoint returns HTTP status classes, sample durations in milliseconds and memory in bytes. The client accepts the canonical envelope and retains compatibility with the older fields. | Verify system panel authentication and process metrics on the target Render instance. |
| Money and MongoDB | Checkout, payment and settlement transactions protect critical writes. Settlement tests cover concurrent claims and rollback after an inserted payout fails. Manual statements remain in the existing statement collection. | Confirm replica-set transactions, index presence and duplicate-key audits on the target cluster. |
| Uploads and infrastructure | Existing routes stream through the patched Cloudinary SDK with opaque asset names. Local regressions cover authorization, MIME and file signature validation, raw document uploads, size limits, CORS, and masked provider failures. Readiness drops during shutdown. Request logs omit query strings and mask reset paths. The final production dependency audit found zero known vulnerabilities. | Verify hosted Cloudinary image operations, provider failure recovery, proxy and rate limiting behavior, external error monitoring, and backup/restore. |

## Contracts for frontend rollout

Use `https://harglimpublish-backend.onrender.com/api` as the Axios base URL. Protected requests use a bearer access token. The [API reference](backend-api-reference.md) lists methods, payload fields, responses and access requirements. [OpenAPI JSON](openapi.json) and the generated [Postman collection](postman_collection.json) provide the machine-readable contract.

| Contract | Client behavior |
| --- | --- |
| Password reset | Display the same confirmation for any submitted address. Use the emailed link to open the current reset screen. Replace the local credentials on reset or change. Handle `429` and honor `Retry-After`. |
| Checkout | Send the selected delivery information, book IDs and quantities, plus a stable `Idempotency-Key` for each logical submission. The retry button reuses the original key and body while the page stays open. After a reload or when a replay omits the QR, recover from My Orders. Payment verification by admin advances the order to `PROCESSING`. |
| Tracking | Number-based lookup now requires the order owner's or admin's bearer token. The client offers a sign-in link that preserves the order number. A different signed-in account receives `404`. |
| Library and wishlist | Read `{success, data, pagination: {total, page, limit, pages}}`. Empty collections return an empty array even when `pages` is zero. The backend defaults to 100 and caps each page at 100. The frontend requests batches of 24. |
| Terms | Render nullable version and effective date when enforcement is disabled. When enabled, show the server's published sections and current acceptance status. Submit the version shown to the author. |
| Manual statements | Use a statement-specific idempotency key. Keep manual statement data in Publisher Statements and use the canonical sales API for analytics and CSV. |
| Compatibility | Historical URL aliases remain mounted. The analytics `/api/admin/stats` alias invokes the same handler as `/api/admin/analytics`. Number-based tracking retains its URL and changes its access requirement. |

## Verification

- The final backend Jest run passed **45 suites and 355 tests** using disposable MongoDB databases and test UPI merchant settings. The payment regression checks owned digital Library readback before UTR, after UTR, and after two attempts to verify payment. Backend ESLint and Git whitespace checks passed.
- The earlier joint run had 199 passing frontend unit tests and three Chromium checkout tests against mocked API responses. The subsequent frontend release report supersedes those frontend counts with the 208 unit and 26 targeted results noted above.
- The OpenAPI parser validated **182 paths and 220 operations**. The served Swagger paths matched the generated file and mounted Express routes. The handover validator found zero missing documented operations, missing write entries, or dangling request schemas.
- A disposable MongoDB `listIndexes` check verified **14** required unique, partial, or sparse indexes across orders, manual statements, payments, categories, settlement claims, payouts, account reset hashes, and terms acceptances.
- Public Render probes on 27 November returned **200** for readiness with MongoDB connected, **200** for Swagger with **214 operations**, and **204** for a checkout CORS preflight from `https://harglimpublishers.com` allowing `Idempotency-Key`. The deployed Swagger count differs from the local contract. Only public read and preflight requests were made.
- Authenticated staging and production workflows remain unverified. The local unit, API-helper and MongoDB evidence does not exercise a hosted browser session or real provider credentials.

## Deployment and migration

The release needs an authorized Render environment, a MongoDB replica set, and a tested restore point. Apply any required index builds before exposing the release to checkout or royalty writes. Confirm these on the target database using read-only index inspection and duplicate aggregation first.

| Collection | Integrity check |
| --- | --- |
| Orders | Unique order number and partial unique `(user, checkoutKey)` for stored keys. Older orders can omit the new fields. |
| Manual statements | Partial unique `(createdBy, requestKey)` and unique active `replacementFor`. Confirm the author/status/time index for statement history. |
| Payments | Confirm unique UTR, successful-payment scope and active-intent indexes against the stored payment purposes. |
| Settlements and payouts | Verify the unique claim source key and unique payout number and settlement indexes. Compare settlement totals, claims and bank references with existing records. |
| Categories and catalogue | Verify unique category name and slug and canonical references. Use the existing category, slug and MRP migrations in dry-run mode first. Inspect duplicates or orphaned records before any data repair. |
| Credentials and terms | Auth versions default to zero for legacy credentials. Reset hash lookup is indexed. Confirm unique terms versions and acceptance per author and version. |

Use the existing audit scripts for auth identities, privileged users, author access, legacy publishing requests, sales royalties, and settlements. Run them against an approved replica or snapshot. Review query plans for large catalogues, term searches, legacy royalty scans and embedded collection membership. Legacy linked-record repairs or merges require separate approval. Payment, event and notification processing still has process-local components. Confirm worker behavior with the intended Render instance count and keep log/alert retention outside the service instance.

Verify the Render Node.js version meets the MongoDB driver requirement of 20.19 or newer. Configure `MONGODB_URI`, `JWT_SECRET`, `CORS_ORIGINS`, `TRUST_PROXY_HOPS`, `MERCHANT_UPI_ID`, `MERCHANT_NAME`, the three Cloudinary variables, and the Resend and reset-origin variables above. The example file documents timeouts, Mongo pool sizes, request limits and feature flags. Run readiness behind the actual proxy, confirm the drain time is shorter than the host termination window, and test logging and alerts without transmitting reset secrets, payment references or customer details. [Environment template](../.env.example) · [Production hardening](production-hardening.md)

### Rollback

1. Keep the prior backend and frontend artifacts and snapshot versions, including environment and terms flag values. If transaction, readback or privacy checks fail, pause checkout and finance writes through the deployment controls before rolling back.
2. Roll back the frontend and backend as a pair. Preserve the tracking authorization change or block number-based tracking at the edge until the corrected backend is restored. A backend rollback predating credential version checks needs a controlled session revocation and JWT rotation so invalidated access tokens remain unusable.
3. Keep additive indexes and stored statements, payments and payout records. Compare order IDs, UTRs, inventory, claims and payouts before retrying mutations. Reuse the original idempotency keys once the corrected build returns.
4. Validate readiness, access rules and the saved-data readbacks before resuming writes. Restore a database snapshot only after approval and reconciliation of writes made since the snapshot.

## Modified code

- Backend auth and HTTP changes span [server.js](../server.js), [environment config](../src/config/environment.js), [auth middleware](../src/middleware/authMiddleware.js), [auth routes](../src/routes/authRoutes.js), [auth controller](../src/controllers/authController.js), [auth service](../src/services/authService.js), [auth repository](../src/repositories/authRepository.js), [User](../src/models/User.js), [AuthSession](../src/models/AuthSession.js), [email utility](../src/utils/emailService.js), and [JWT utility](../src/utils/tokenUtils.js).
- Commerce and fulfillment changes span [Order](../src/models/Order.js), [order routes](../src/routes/orderRoutes.js), [order controller](../src/controllers/orderController.js), [order service](../src/services/orderService.js), [payment bridge](../src/services/orderPaymentBridgeService.js), [shipment service](../src/services/shipmentService.js), and [manual courier adapter](../src/shipping/couriers/manualCourierAdapter.js).
- Account, editorial and accounting changes span [admin service](../src/services/adminCoreService.js), [admin repository](../src/repositories/adminCoreRepository.js), [author service](../src/services/authorService.js), [author repository](../src/repositories/authorRepository.js), [user controller](../src/controllers/userController.js), [user service](../src/services/userService.js), [user repository](../src/repositories/userRepository.js), [settlement service](../src/services/royaltySettlementService.js), and [settlement repository](../src/repositories/royaltySettlementRepository.js).
- Frontend changes cover the [checkout](../../Hargilm_publishers/app/checkout/checkout/page.tsx), [tracking](../../Hargilm_publishers/app/track-order/page.tsx), [library](../../Hargilm_publishers/app/dashboard/library/page.tsx), [wishlist](../../Hargilm_publishers/app/dashboard/wishlist/page.tsx), [royalty author selector](../../Hargilm_publishers/app/admin/royalties/page.tsx), [metrics parser](../../Hargilm_publishers/lib/runtime-metrics.ts), [terms parser](../../Hargilm_publishers/lib/publishing-terms.ts), [terms field](../../Hargilm_publishers/components/authors/publishing-terms-field.tsx), [contract tests](../../Hargilm_publishers/lib/handover-contracts.test.ts), and [browser checkout regression](../../Hargilm_publishers/tests-e2e/phase-one.spec.ts).
- Upload and dependency changes span [Cloudinary configuration](../src/config/cloudinary.js), [upload controller](../src/controllers/uploadController.js), [upload regressions](../tests/uploads.test.js), [Swagger mount](../src/docs/swagger.js), [package manifest](../package.json), and [dependency lockfile](../package-lock.json). Express, Mongoose, Cloudinary, Multer and compression moved to patched versions. Direct SDK streaming, generated OpenAPI and structured request logs replaced obsolete package dependencies. The Jest command enables VM modules for the updated MongoDB driver.
- Backend regression changes cover [auth](../tests/auth.test.js), [admin operations](../tests/admin.operations.test.js), [events](../tests/event.infrastructure.test.js), [invoices](../tests/invoice.integration.test.js), [checkout and payments](../tests/order.payment.integration.test.js), [payment purposes](../tests/payment.purpose.test.js), [settlements](../tests/royalty.settlement.test.js), [shipments](../tests/shipment.integration.test.js), and [manual statements and private collections](../tests/sprint12.integration.test.js).
- Contract documentation changes cover the [route inventory](../src/docs/apiInventory.js), [OpenAPI builder](../src/docs/openapiSpec.js), generated JSON/YAML and Postman files, [complete handover](HM_BACKEND_COMPLETE_HANDOVER.md), and [API reference](backend-api-reference.md). Earlier working-tree changes to manual royalty persistence, terms metadata, catalogue fields, and upload hardening were included in the verification.
