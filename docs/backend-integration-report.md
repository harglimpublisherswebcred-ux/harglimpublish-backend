# Backend and Frontend Integration Report

26 November 2026 · Backend `main` at `99ab226` · Frontend `Hargilm_publishers` at `a27a2a1` with local working-tree changes

This report is the baseline audit of that commit. See [Production Hardening Addendum](production-hardening.md) for contracts changed in the subsequent implementation.

The backend implements the storefront, user accounts, checkout, author publishing, editorial review, royalties, fulfillment, and admin operations. The main release issues are a broken production password-recovery flow, contact and address fields on the public tracking response, an unenforced terms check on the frontend’s manuscript submission route, and a System page parser that rejects the backend’s metrics response.

The [complete API reference](backend-api-reference.md) lists **223 mounted operations**, grouped by feature. Each entry gives its purpose, access requirements, request inputs, successful response shape, and source. The reference includes **59 request payload definitions**. Use the [OpenAPI JSON](openapi.json) and [Postman collection](postman_collection.json) for tooling and the reference for source-verified differences.

## Backend scope and stored data

The Express API serves JSON, invoice downloads, Swagger, and health checks. MongoDB stores application records through Mongoose. Domain services handle pricing, ownership, state transitions, and other rules. Repository code reads and writes records. Workers and subscribers process downstream activity such as invoices, notifications, shipping, analytics, and maintenance. [Architecture](architecture.md) · [Models](../src/models) · [Event catalogue](../src/events/eventCatalog.js)

| Area | What the backend holds or returns | Frontend use |
| --- | --- | --- |
| Accounts and access | `User`, `AuthIdentity`, `AuthSession`, role, profile, saved addresses, and refresh-session state | Sign in, restore user context, show own account data, and gate navigation on capabilities |
| Catalog and website | `Book`, `Category`, `Review`, `Content`, `Spotlight`, and `ContactRequest` | Render catalog and search, CMS pages, featured content, reviews, and contact forms |
| Checkout and payments | `Order`, `Payment`, `PaymentLedger`, `InventoryReservation`, and `InventoryLedger` | Use server totals, show the QR, submit UTR, and display verified order state |
| Invoices and fulfillment | `Invoice`, `Shipment`, `ShipmentLedger`, `Notification`, and `Counter` | Download invoice files, show tracking history and status, and manage notifications |
| Editorial publishing | `AuthorApplication`, `PublishPackage`, `PublishRequest`, `PublishingTermsAcceptance`, and the author-owned `Book` draft | Apply, choose a package, accept terms, upload the manuscript, create a draft, submit it, and display review state |
| Paid author access | `AuthorAccessPlan`, `AuthorAccessPurchase`, and `AuthorAccessEntitlement` | Show purchase and verification actions only when the feature and capabilities allow them |
| Royalties and reporting | `RoyaltySettlement`, `RoyaltySettlementClaim`, `RoyaltyPayout`, `ManualRoyaltyStatement`, plus `AnalyticsEvent` | Display sales and royalties, settlement status, and separately recorded manual statements |
| External services and memory | Cloudinary handles uploaded files, Google verifies sign-in credentials, and Resend supports configured email flows. Runtime metrics and default rate-limit counters are held per process | Keep credentials on the backend. Treat process metrics as instance-level data and use media references returned by the API |

## Frontend integration examples

Use the configured backend origin, including `/api` exactly once. Local development defaults to `http://localhost:5000`. The documented Render origin is `https://harglimpublish-backend.onrender.com`. Infrastructure endpoints `/health` and `/health/ready` sit at the origin root. Swagger is served at `/api/docs` and the live spec at `/api/docs.json`. [Deployment guide](deployment.md) · [Swagger mount](../src/docs/swagger.js)

### Sign-in and account context

Send `POST /api/auth/login` with `{ "email": "reader@example.com", "password": "example-password" }`. Google sign-in sends `{ "credential": "<Google ID token>" }` to `POST /api/auth/google`. Registration sends `name`, `email`, and `password` and creates a reader. The successful login and Google responses use `200`, and registration uses `201`. The response envelope contains `data.user`, `data.token`, `data.refreshToken`, and `data.refreshTokenExpiresAt`. Protected calls use the access token as `Authorization: Bearer <token>`.

After sign-in, read `GET /api/users/me/context` for roles, capabilities, and feature flags. Refresh with `POST /api/auth/refresh` and `{ "refreshToken": "<current refresh token>" }`. Keep the rotated token from the response, coordinate concurrent refreshes, and retry the original request once. Auth validation can return `errors[]` with field paths and messages. Support that along with normal `message` responses. [Auth controller](../src/controllers/authController.js) · [Auth validators](../src/validators/authValidator.js) · [Frontend API client](../../Hargilm_publishers/lib/api.ts)

### Catalog, reviews, and website content

Use `GET /api/books` and `GET /api/search` for server-side search, filters, sorting, and pagination. Use `GET /api/books/{slug}` for the public book page and keep `_id` for checkout and admin book operations. Public categories use slugs for detail pages. Catalog and category list responses return an array in `data` with top-level `pagination`. `GET /api/content` returns CMS data under `data` and also spreads those fields at the top level. Some CMS fields ending in `Json` are stored as strings. Parse those once and guard malformed content. Use the slug-based review routes for book pages and wait for approved moderation state before showing public reviews. [Book controller](../src/controllers/bookController.js) · [Category controller](../src/controllers/categoryController.js) · [Content controller](../src/controllers/contentController.js) · [Review routes](../src/routes/bookRoutes.js)

### Checkout, payment, and tracking

Send `POST /api/orders` with `items` containing `{ "book": "<book _id>", "quantity": 1 }`, a `shippingAddress`, and `paymentMethod: "UPI"`. See [OrderCreateRequest](backend-api-reference.md#ordercreaterequest) for shipping fields. The backend recalculates the payable amount using `Book.mrp`. Current checkout sets shipping and tax to zero. HTTP `201` returns `{ "success": true, "data": { "order": {}, "payment": {} } }`. Read the created order ID and the payment QR or UPI link from that envelope. [Order controller](../src/controllers/orderController.js) · [Checkout service](../src/services/orderPaymentBridgeService.js) · [Frontend checkout](../../Hargilm_publishers/app/checkout/checkout/page.tsx)

Send `PUT /api/orders/{id}/verify-payment` with `{ "utr": "<payment reference>" }`. A successful response contains the updated order in `data`. Show “reference submitted” while admin review is pending. Use `GET /api/orders/{id}` for authenticated owner or admin readback and `GET /api/orders/{id}/tracking` for protected tracking. After an ambiguous checkout timeout, check order history before creating another order. The existing frontend has an explicit recovery state for this. [Order routes](../src/routes/orderRoutes.js) · [Frontend checkout](../../Hargilm_publishers/app/checkout/checkout/page.tsx)

### Author manuscript submission and terms

Fetch `GET /api/publish-packages`, `GET /api/publishing-terms`, and the authenticated `GET /api/authors/me/publishing-terms`. Public terms config contains `currentVersion`, `effectiveAt`, and `enforcementEnabled`. Author status also contains `accepted`, `requiresAcceptance`, `acceptedVersion`, and `acceptedAt`. Show the relevant CMS terms before accepting. Send `{ "version": "<currentVersion>" }` to `POST /api/authors/me/publishing-terms/accept` and reload author status. On version conflict, reload both the content and the active version. [Terms controller](../src/controllers/publishingTermsController.js) · [Terms service](../src/services/publishingTermsService.js)

The frontend uploads multipart `document` to `POST /api/authors/me/uploads/document`, reads `data.url`, and creates a draft with `POST /api/authors/me/books`. Draft creation returns `201` with `data.book`. It then sends `POST /api/authors/me/books/{bookId}/submit` with `fileUrl` and an active `packageId`, plus `genre` and `wordCount` where provided. Submission returns `201` with `data.book` and `data.publishRequest`. Refetch the owned book and show its editorial state. Keep the same draft and uploaded file when a recoverable submission fails. [Author book controller](../src/controllers/authorBookController.js) · [Frontend manuscript page](../../Hargilm_publishers/app/author/manuscripts/new/page.tsx) · [Frontend submission helper](../../Hargilm_publishers/lib/author-manuscript.ts)

### Author dashboard, royalties, and settlements

Read `/api/users/me/context` and `/api/authors/me/dashboard-access` before showing purchase UI. Free author publishing has its own role checks. Dashboard, analytics, performance, and royalties use the dashboard access gate. When paid access is disabled, hide the purchase form and recognize `409 AUTHOR_DASHBOARD_PAID_ACCESS_DISABLED`. When enabled, `POST /api/authors/me/dashboard-access/purchase` selects the backend’s active plan without a client price. Use the purchase ID and `{ "utr": "<reference>" }` for verification submission. [Author routes](../src/routes/authorRoutes.js) · [Author access controller](../src/controllers/authorAccessController.js)

Keep order-derived royalties, royalty settlements, and manually entered royalty statements distinct in the UI. An admin can preview, create, approve, cancel, or mark a settlement paid. Mark-paid accepts a `transactionReference` and optional payout metadata and returns `data.settlement` and `data.payout`. It records an external payout rather than transferring money. Manual statements have their own create and void actions and author projection. [Settlement controller](../src/controllers/royaltySettlementController.js) · [Manual royalty controller](../src/controllers/manualRoyaltyController.js)

### Admin, fulfillment, and downloads

Admin routes require an admin token. Read the response contract per endpoint. Several operations use `data.items` with `data.pagination`, while others return `data[]` with top-level `pagination`. Invoices can return a binary attachment. Request the protected download as a blob and use its `Content-Type` and `Content-Disposition` when available. [Order operations controller](../src/controllers/adminOperationsController.js) · [Invoice controller](../src/controllers/adminInvoiceController.js) · [User controller](../src/controllers/userController.js)

`GET /api/admin/shipments/couriers` returns `{ "success": true, "data": [ ... ] }`. Each item has `provider`, `name`, `mode`, `available`, `supportsAutomaticBooking`, `supportsManualTracking`, and `status`. Only manual courier assignment is currently available. The frontend already accepts this array. Use the capability flags to show tracking inputs, then refresh admin and reader tracking after a correction. [Courier catalogue](../src/services/courierCatalogService.js) · [Frontend courier parser](../../Hargilm_publishers/lib/courier-capabilities.ts)

## Fixes and ownership

| Priority | Owner | Finding and acceptance check |
| --- | --- | --- |
| P0 | Backend | **Public order tracking exposes customer data.** The public response includes email, phone, shipping address, items, and total price. Restrict its projection to the public tracking state and use the authenticated owner endpoint for private details. Verify anonymous and signed-in responses against separate field allowlists. [Order service](../src/services/orderService.js) · [Order routes](../src/routes/orderRoutes.js) |
| P0 | Backend | **The active manuscript submission path does not enforce versioned terms.** `/api/publish-requests` checks and snapshots acceptance. `/api/authors/me/books/{bookId}/submit`, which the frontend uses, creates the review request directly. Apply the same acceptance check and snapshot to draft submission and resubmission. Verify `403` for missing acceptance with enforcement enabled and verify the accepted version on the saved request. [Legacy publishing service](../src/services/publishingService.js) · [Draft submission service](../src/services/authorBookService.js#L275) · [Frontend submission](../../Hargilm_publishers/lib/author-manuscript.ts) |
| P0 | Backend | **Forgot-password cannot complete in production.** The frontend asks for email and waits for a reset link. The backend saves the token hash and expiry without sending the raw token in a reset email. Send through the configured email provider and return the same generic response whether the account exists or not. Verify delivery, expiry, one-time use, and existing-session revocation on staging. [Auth service](../src/services/authService.js#L196) · [Email service](../src/utils/emailService.js) · [Frontend forgot-password page](<../../Hargilm_publishers/app/(auth)/forgot-password/page.tsx>) |
| P0 before payouts | Backend | **Settlement and payout writes can diverge.** `markPaid` creates the payout before saving settlement status. Approval and cancellation also update claims separately. Use a transaction for each state transition and define retry behavior. Test a failure between writes and concurrent attempts. [Settlement service](../src/services/royaltySettlementService.js#L96) |
| P1 | Frontend and backend | **The System page rejects the runtime metrics payload.** The backend emits `requests.statusClasses`, `requests.durationMs`, and `memoryBytes`. The frontend expects other field names and validates three-digit HTTP status keys. Make the frontend read `2xx`–`5xx` buckets, millisecond latencies, and byte counts. Publish that shape as the backend response schema and test the parser using an actual backend snapshot. [Backend metrics](../src/observability/runtimeMetrics.js) · [Frontend parser](../../Hargilm_publishers/lib/runtime-metrics.ts) · [Frontend fixture](../../Hargilm_publishers/lib/handover-contracts.test.ts) |
| P1 | Frontend and backend | **A valid disabled-terms configuration can block the manuscript form.** The API can return `null` version or effective date. The parser checks both before considering `enforcementEnabled`. Let the disabled state proceed on the frontend and validate required versioned configuration at startup when enforcement is enabled. Test disabled, configured, and version-change states. [Terms service](../src/services/publishingTermsService.js) · [Environment validator](../src/config/environment.js) · [Frontend terms parser](../../Hargilm_publishers/lib/publishing-terms.ts) |
| P1 | Backend, then frontend | **Book language has no canonical persistence in this backend.** The frontend has a language field and readback UI. Add an optional validated `language` to the book model and supported write paths. Return it through admin, author, and public reads. Preserve unknown values on older books and verify save, reload, and unrelated edits. [Book model](../src/models/Book.js) · [Frontend language field](../../Hargilm_publishers/components/books/book-language-field.tsx) |
| P1 | Backend, with frontend recovery | **Checkout and manual statement creation lack a client-supplied idempotency contract.** Keep the current recover-before-retry UI. Add request identity and replay semantics for creation, then test duplicated requests and an interrupted response after commit. [Checkout service](../src/services/orderPaymentBridgeService.js) · [Manual statement service](../src/services/manualRoyaltyService.js) · [Frontend checkout](../../Hargilm_publishers/app/checkout/checkout/page.tsx) |
| P1 | Backend | **Browser diagnostics headers are not exposed by the CORS configuration.** Expose `X-Request-Id`, `Retry-After`, and invoice `Content-Disposition` to approved frontend origins. Verify an allowed origin can read the headers and a controlled `429` can be handled. Use `err.statusCode || err.status || 500` consistently for the error response so framework errors keep their original status. [CORS config](../src/config/http.js) · [Server error handler](../server.js#L198) |
| P1 | Backend and frontend | **Generated contracts have coverage and payload gaps.** Six mounted application routes are missing from OpenAPI. Generic success examples also obscure login token nesting, checkout’s order/payment wrapper, invoice attachments, metrics, and courier capabilities. Compare the mounted route stack with the generated contract in CI. Add operation schemas and then regenerate frontend types and Postman examples. [API reference](backend-api-reference.md) · [OpenAPI builder](../src/docs/openapiSpec.js) |
| P2 | Product and backend | **External couriers are not configured.** The existing manual flow can ship orders. Add provider adapters, credentials, booking, status synchronization, and provider tests if automated shipping is in scope. Keep provider-dependent controls disabled until the catalogue reports availability. [Courier catalogue](../src/services/courierCatalogService.js) · [Shipment service](../src/services/shipmentService.js) |

### Mounted application routes missing from OpenAPI

| Operation | Purpose |
| --- | --- |
| `GET /api/orders/{id}` | Owner or admin order detail |
| `POST /api/reviews` | Create review by book ID or slug |
| `PUT /api/reviews/{id}` | Edit a review |
| `DELETE /api/reviews/{id}` | Delete a review |
| `GET /api/admin/stats` | Admin analytics compatibility alias |
| `GET /api/authors/{id}/royalties/history` | Authorized author royalty-history compatibility route |

The developer portal and Swagger UI/JSON account for the other three operations outside OpenAPI. The current handover validator passes because it checks the declared inventory. The mounted-route comparison found all 214 inventory operations in the application and identified the extra routes above. The admin review moderation route also uses `reviewId` at runtime and `id` in OpenAPI for the same URL pattern. [Mounted API reference](backend-api-reference.md) · [Handover validator](../scripts/validateHandoverDocs.js)

## Verification status

- Backend lint and syntax checks previously passed. The focused Jest run passed 13 tests in environment validation, controller architecture, and upload handling. The full database-backed run stopped after the disposable MongoDB binary download stalled.
- The Express route stack was loaded for this report and compared with the 214 checked-in operations. The handover validator passed. The contracts above come from the local backend and the relevant frontend working-tree files.
- The frontend metrics parser rejected a snapshot from the current backend implementation. The frontend terms parser also rejected the backend’s valid disabled configuration with null version and effective date. Both failures were reproduced locally without a database.
- Live deployment configuration, authenticated staging flows, MongoDB record contents, and external-provider delivery remain unverified. The filenames and model map describe what the backend can store.
