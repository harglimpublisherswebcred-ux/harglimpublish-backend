# Production Hardening Addendum

## Publishing Terms

The terms flow is versioned and append-only.

1. `GET /api/publishing-terms` returns the current version, effective date, enforcement flag, published sections, and author guidelines.
2. `GET /api/authors/me/publishing-terms` returns the authenticated author's acceptance status.
3. `POST /api/authors/me/publishing-terms/accept` with `{ "version": "<currentVersion>" }` records an immutable acceptance.
4. When `PUBLISHING_TERMS_ENFORCEMENT_ENABLED=true`, both `POST /api/publish-requests` and `POST /api/authors/me/books/{bookId}/submit` require a matching author acceptance and snapshot its ID, version, and timestamp.

Publish the CMS terms and set `PUBLISHING_TERMS_VERSION` and `PUBLISHING_TERMS_EFFECTIVE_AT` before enabling enforcement. Each version is bound to its CMS content when it receives its first acceptance. An existing version’s earliest acceptance also establishes the content hash. Use the `sections` returned with the version when presenting the terms. Deploy the frontend flow before enabling enforcement.

| HTTP | Error code | Action |
| --- | --- | --- |
| 403 | `PUBLISHING_TERMS_ACCEPTANCE_REQUIRED` | Refresh author status and accept the current version. |
| 409 | `PUBLISHING_TERMS_VERSION_MISMATCH` | Refresh the terms and submit the returned version. |
| 409 | `PUBLISHING_TERMS_VERSION_CONFLICT` | Publish the changed content under a new version. |
| 503 | `PUBLISHING_TERMS_NOT_CONFIGURED` | Configure the version and effective date. |
| 503 | `PUBLISHING_TERMS_NOT_PUBLISHED` | Publish at least one CMS section with a title and content. |

## CORS And Rate Limiting

Production startup requires `CORS_ORIGINS` or `FRONTEND_URL`. `CORS_ORIGINS` accepts a comma-separated allowlist. Requests without an Origin header remain valid for server-to-server clients. Credentialed CORS remains disabled by default.

Global and authentication limits are configurable through `RATE_LIMIT_*` and `AUTH_RATE_LIMIT_*`. `UPLOAD_RATE_LIMIT_MAX` and `SENSITIVE_WRITE_RATE_LIMIT_MAX` set independent quotas within the global window. `TRUST_PROXY_HOPS` defaults to one in production. Match the value to the deployed proxy chain. Allowed origins can read `X-Request-Id`, `Retry-After`, rate-limit headers, and invoice `Content-Disposition`. OPTIONS requests are excluded. The default store is per process.

## Health And Metrics

- `GET /health` is a liveness check.
- `GET /health/ready` returns 200 only while MongoDB is connected and 503 otherwise.
- `GET /api/admin/operations/runtime-metrics` is admin-only and returns per-process request totals, in-flight requests, status classes, p50/p95/p99 latency samples, uptime, and memory usage.

Runtime metrics reset when the process restarts and are not a substitute for Render/Atlas monitoring or a shared metrics platform.

The response uses `requests.statusClasses` for `2xx` through `5xx`, `requests.durationMs` for millisecond latency, `uptimeSeconds` for elapsed seconds, and `memoryBytes` for process memory.

Readiness returns `503` while the server drains during shutdown. Use `SHUTDOWN_TIMEOUT_MS` to keep the drain deadline inside the hosting platform's termination window.

## Password recovery and checkout

Set `RESEND_API_KEY`, a verified sender in `FROM_EMAIL`, and the HTTPS frontend origin in `PASSWORD_RESET_FRONTEND_URL`. The public request returns a generic acknowledgement. A reset link expires in 10 minutes and is consumed once. Access and refresh credentials issued before a reset or password change become invalid.

Use a replica set and build the unique checkout key index before accepting order writes. The client uses the same `Idempotency-Key` and body for a checkout retry. Treat order-number lookup as private and require the owner's or an admin's bearer token.

## Courier Capabilities

`GET /api/admin/shipments/couriers` returns the backend-owned provider catalogue. The frontend may present only entries with `available=true` as configured. Manual courier assignment is available. External providers remain `NOT_CONFIGURED` until credentials and real adapters are added.

## OpenAPI Certification

Settlement request schemas live only under `components.schemas`. Generated operation responses contain valid HTTP response keys. The regression suite rejects any non-status response key before release.

## Books and Author Images

Admin and author book writes accept an optional `language` string. It is NFC-normalized and whitespace is trimmed and collapsed. Custom Unicode language names are supported up to 80 characters. Omission preserves the stored value or the absence of a value. Verify the MongoDB text index uses `_searchLanguage` as its language override before permitting multilingual writes. The existing `npm run migrate:book-language-index:dry-run` reports the index state.

Public author projections use the same user ID and `profilePicture` as populated catalog books. New author photo references must be image URLs from the configured Cloudinary account and the `harglim/images` upload folder. An unchanged legacy reference is accepted. Submit an empty string or `null` to clear the photo. Both image upload paths check the declared type, filename extension, leading file bytes, and the upload size cap.

## Manual Royalty Statements

Send `Idempotency-Key` with a new statement, and reuse the same key and payload when recovering a failed response. A reused key with a different payload returns `409 MANUAL_ROYALTY_IDEMPOTENCY_CONFLICT`. The backend calculates each line and statement total in integer paise and reports them in INR. Dates can be ISO timestamps or date-only values. Date-only upper bounds include the whole UTC day. Author lists are scoped to active statements for the authenticated author and exclude admin audit identities. Voiding preserves the original line amounts and totals.

Admin lists accept `status=RECORDED` or `status=VOID`. When creating a linked replacement, send `replacementFor` with the ID of a void statement for the same author. The database permits one recorded replacement per original. Line items with `bookId` use the saved book title. Unlinked lines require `bookTitle`.

## Author Sales Reporting

Period analytics uses an inclusive `startDate` and `endDate` and groups sales by UTC day. The series and period summary include orders, sale lines, units, gross revenue, known royalty, and the count of lines with missing rates. Amounts are rounded to two decimal places after aggregation. Revenue includes paid orders in processing, shipped, or delivered states. Author ownership uses the sale-time snapshot when available. Book performance reports the lifetime breakdown. The dashboard’s `sales.unattributed` accounts for lines that cannot join to the author’s current book breakdown. Missing rate and book information stays explicitly unavailable. Historical records require authoritative snapshots for any correction.

## Staging Acceptance

- With staging author and admin sessions, verify the same saved photo on the directory, profile, and book response. Read Saiyara’s book and linked author by ID before making any record correction. Leave missing language values empty until an authoritative value is available.
- Publish the terms and verify owner-specific acceptance, a version conflict, and editorial readback for submissions and resubmissions. Use disposable staging records to check manual royalty retries, void history, and settlement reconciliation.
- Confirm the configured frontend origin can read browser response headers on a controlled `429`. Verify the proxy hop count in the hosting configuration. Read runtime metrics as an admin and verify that a manual tracking correction appears once for the reader while preserving shipment status.
