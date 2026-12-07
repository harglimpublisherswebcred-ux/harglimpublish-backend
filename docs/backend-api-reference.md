# Backend API Reference

Mounted operations on backend commit `99ab226` with the 27 November 2026 readiness changes. See the [Backend and Frontend Integration Report](backend-integration-report.md) for workflow examples, stored data and fix ownership.

Append the documented path to `https://harglimpublish-backend.onrender.com`. Frontend clients that already use the `/api` base prefix should omit the repeated prefix. The [OpenAPI contract](openapi.json) lists 220 API and health operations. Browse the deployed schema at [Swagger UI](https://harglimpublish-backend.onrender.com/api/docs). Send `Authorization: Bearer <access-token>` on protected routes. Braced path segments are required. Query fields are optional unless marked required.

Responses show successful HTTP status and the controller envelope. A service method shown inside `data` identifies the response producer. Open its linked source for the returned fields and any nested records. Direct handler errors are listed where visible. Middleware, ownership checks and services can add errors. Payload fields and examples come from checked-in OpenAPI and may need runtime validation. The developer portal and Swagger endpoints are documented here as platform routes.

## API groups

- [System](#system) (6)
- [Authentication](#authentication) (12)
- [Books](#books) (11)
- [Categories](#categories) (3)
- [Content](#content) (1)
- [Spotlights](#spotlights) (1)
- [Contact](#contact) (2)
- [Author Applications](#author-applications) (2)
- [Admin Core](#admin-core) (20)
- [Orders](#orders) (7)
- [Admin Operations](#admin-operations) (18)
- [Admin Spotlights](#admin-spotlights) (4)
- [Admin Analytics](#admin-analytics) (7)
- [Admin Users](#admin-users) (12)
- [Admin Content](#admin-content) (2)
- [Admin Publishing](#admin-publishing) (6)
- [Admin Categories](#admin-categories) (6)
- [Admin Invoices](#admin-invoices) (4)
- [Admin Notifications](#admin-notifications) (4)
- [Admin Shipments](#admin-shipments) (8)
- [Admin Author Access](#admin-author-access) (12)
- [Manual Royalties](#manual-royalties) (5)
- [Royalty Settlements](#royalty-settlements) (10)
- [Uploads](#uploads) (4)
- [Users](#users) (27)
- [Author Access](#author-access) (3)
- [Authors](#authors) (8)
- [Author Dashboard](#author-dashboard) (5)
- [Author Publishing](#author-publishing) (8)
- [Publishing](#publishing) (5)
- [Request payload catalog](#request-payload-catalog)

## System

### GET /

Developer portal.

- Access Public
- Request No request body or parameters declared.
- Response 200 HTML.
- Source [developerPortal.js](../src/docs/developerPortal.js)

### GET /health

Health check.

- Access Public
- Request No request body or parameters declared.
- Response 200 JSON {status, message}.
- Contract note Returns server liveness only.
- Source [server.js](../server.js)

### GET /health/ready

Readiness check.

- Access Public
- Request No request body or parameters declared.
- Response 200 or 503 JSON {status, database, uptimeSeconds, timestamp}.
- Contract note Returns 200 only when MongoDB is connected; otherwise returns 503.
- Source [server.js](../server.js)

### GET /api/docs

Swagger UI and browser assets.

- Access Public
- Request No request body or parameters declared.
- Response 200 HTML and browser assets.
- Source [swagger.js](../src/docs/swagger.js)

### GET /api/docs.json

OpenAPI description for the request host.

- Access Public
- Request No request body or parameters declared.
- Response 200 OpenAPI JSON document.
- Source [swagger.js](../src/docs/swagger.js)

### GET /api/stats/public

Get public published-book and active-author totals.

- Access Public
- Request No request body or parameters declared.
- Response `200 JSON {success: true, data: publicStatsService.getPublicStats(…)}`.
- Service [publicStatsService.js 8](../src/services/publicStatsService.js#L8)
- Source [publicStatsController.js 3](../src/controllers/publicStatsController.js#L3) · [publicStatsRoutes.js 5](../src/routes/publicStatsRoutes.js#L5)


## Authentication

### POST /api/auth/register

Register user.

- Access Public
- Request `application/json` [RegisterRequest](#registerrequest) (required by spec)
- Response `201 JSON {success: true, data: {user, token, refreshToken, refreshTokenExpiresAt}}`.
- Contract note Auth endpoints use a stricter 10 requests per 15 minutes limiter.
- Service [authService.js 57](../src/services/authService.js#L57)
- Source [authController.js 19](../src/controllers/authController.js#L19) · [authRoutes.js 8](../src/routes/authRoutes.js#L8)

### POST /api/auth/login

Login user.

- Access Public
- Request `application/json` [LoginRequest](#loginrequest) (required by spec)
- Response `200 JSON {success: true, data: {user, token, refreshToken, refreshTokenExpiresAt}}`.
- Contract note Auth endpoints use a stricter 10 requests per 15 minutes limiter and return a JWT token on success.
- Service [authService.js 75](../src/services/authService.js#L75)
- Source [authController.js 31](../src/controllers/authController.js#L31) · [authRoutes.js 9](../src/routes/authRoutes.js#L9)

### POST /api/auth/google

Login or sign up with Google Identity Services credential.

- Access Public
- Request `application/json` [GoogleLoginRequest](#googleloginrequest) (required by spec)
- Response `200 JSON {success: true, data: {user, token, refreshToken, refreshTokenExpiresAt}}`.
- Contract note Server verifies Google ID token against GOOGLE_CLIENT_ID. New Google users are always created as reader.
- Service [authService.js 86](../src/services/authService.js#L86)
- Source [authController.js 43](../src/controllers/authController.js#L43) · [authRoutes.js 10](../src/routes/authRoutes.js#L10)

### GET /api/auth/me

Get current user.

- Access Bearer
- Request No request body or parameters declared.
- Response `200 JSON {success: true, data: authService.getCurrentUser(…)}`. Direct errors `500`.
- Service [authService.js 232](../src/services/authService.js#L232)
- Source [authController.js 55](../src/controllers/authController.js#L55) · [authRoutes.js 11](../src/routes/authRoutes.js#L11)

### POST /api/auth/refresh

Refresh access token using refresh token or bearer fallback.

- Access Public / optional Bearer
- Request `application/json` [RefreshTokenRequest](#refreshtokenrequest) (required by spec)
- Response `200 JSON {success: true, data: {user, token, refreshToken, refreshTokenExpiresAt}}`.
- Service [authService.js 161](../src/services/authService.js#L161)
- Source [authController.js 64](../src/controllers/authController.js#L64) · [authRoutes.js 12](../src/routes/authRoutes.js#L12)

### POST /api/auth/logout

Logout and revoke refresh session.

- Access Public / optional Bearer
- Request `application/json` [LogoutRequest](#logoutrequest) (required by spec)
- Response `200 JSON {success: true, data: authService.logout(…)}`.
- Service [authService.js 182](../src/services/authService.js#L182)
- Source [authController.js 76](../src/controllers/authController.js#L76) · [authRoutes.js 13](../src/routes/authRoutes.js#L13)

### POST /api/auth/forgot-password

Request a password reset email.

- Access Public
- Request `application/json` [ForgotPasswordRequest](#forgotpasswordrequest) (required by spec)
- Response `200 JSON {success: true, data: authService.forgotPassword(…)}`.
- Service [authService.js 196](../src/services/authService.js#L196)
- Source [authController.js 89](../src/controllers/authController.js#L89) · [authRoutes.js 14](../src/routes/authRoutes.js#L14)

### PUT /api/auth/me

Update current user profile alias.

- Access Bearer
- Request `application/json` [UserUpdateRequest](#userupdaterequest)
- Response `200 JSON {success: true, data: userService.updateProfile(…)}`.
- Contract note Compatibility alias for PUT /api/users/me and PUT /api/users/{id}.
- Service [userService.js 147](../src/services/userService.js#L147)
- Source [userController.js 71](../src/controllers/userController.js#L71) · [authRoutes.js 15](../src/routes/authRoutes.js#L15)

### PUT /api/auth/reset-password/{token}

Reset password with token.

- Access Public
- Request path `{token}` · `application/json` [ResetPasswordRequest](#resetpasswordrequest) (required by spec)
- Response `200 JSON {success: true, data: authService.resetPassword(…)}`.
- Service [authService.js 209](../src/services/authService.js#L209)
- Source [authController.js 97](../src/controllers/authController.js#L97) · [authRoutes.js 16](../src/routes/authRoutes.js#L16)

### POST /api/auth/reset-password/{token}

Reset password with token alias.

- Access Public
- Request path `{token}` · `application/json` [ResetPasswordRequest](#resetpasswordrequest) (required by spec)
- Response `200 JSON {success: true, data: authService.resetPassword(…)}`.
- Service [authService.js 209](../src/services/authService.js#L209)
- Source [authController.js 97](../src/controllers/authController.js#L97) · [authRoutes.js 17](../src/routes/authRoutes.js#L17)

### PUT /api/auth/change-password

Change current user password.

- Access Bearer
- Request `application/json` [ChangePasswordRequest](#changepasswordrequest) (required by spec)
- Response `200 JSON {success: true, data: authService.changePassword(…)}`.
- Service [authService.js 222](../src/services/authService.js#L222)
- Source [authController.js 105](../src/controllers/authController.js#L105) · [authRoutes.js 18](../src/routes/authRoutes.js#L18)

### POST /api/auth/change-password

Change current user password alias.

- Access Bearer
- Request `application/json` [ChangePasswordRequest](#changepasswordrequest) (required by spec)
- Response `200 JSON {success: true, data: authService.changePassword(…)}`.
- Service [authService.js 222](../src/services/authService.js#L222)
- Source [authController.js 105](../src/controllers/authController.js#L105) · [authRoutes.js 19](../src/routes/authRoutes.js#L19)


## Books

### GET /api/books

List books.

- Access Public
- Request query `q` (string), `search` (string), `page` (integer, default 1), `limit` (integer, default 10), `category` (string), `minPrice` (number), `maxPrice` (number), `format` (string), `minRating` (string), `sort` (string), `featured` (boolean), `bestseller` (boolean), `newRelease` (boolean)
- Response `200 JSON {success: true, data: result.data, pagination}`.
- Contract note All filters and sorting are applied server-side before pagination. Sort values: newest, price_asc, price_desc, rating, featured.
- Service [catalogService.js 49](../src/services/catalogService.js#L49)
- Source [bookController.js 6](../src/controllers/bookController.js#L6) · [bookRoutes.js 7](../src/routes/bookRoutes.js#L7)

### GET /api/books/{slug}

Get book by slug.

- Access Public
- Request path `{slug}`
- Response `200 JSON {success: true, data: catalogService.getBookBySlug(…)}`.
- Service [catalogService.js 107](../src/services/catalogService.js#L107)
- Source [bookController.js 18](../src/controllers/bookController.js#L18) · [bookRoutes.js 8](../src/routes/bookRoutes.js#L8)

### GET /api/books/{slug}/related

Get related books.

- Access Public
- Request path `{slug}` · query passed to the controller service
- Response `200 JSON {success: true, data: catalogService.getRelatedBooks(…)}`.
- Service [catalogService.js 123](../src/services/catalogService.js#L123)
- Source [bookController.js 42](../src/controllers/bookController.js#L42) · [bookRoutes.js 9](../src/routes/bookRoutes.js#L9)

### GET /api/books/{slug}/reviews

List approved book reviews.

- Access Public
- Request path `{slug}` · query `page` (integer, default 1), `limit` (integer, default 10)
- Response `200 JSON {success: true, data: result.data, pagination}`.
- Service [catalogService.js 130](../src/services/catalogService.js#L130)
- Source [bookController.js 54](../src/controllers/bookController.js#L54) · [bookRoutes.js 10](../src/routes/bookRoutes.js#L10)

### POST /api/books/{slug}/reviews

Create book review.

- Access Bearer
- Request path `{slug}` · `application/json` [ReviewRequest](#reviewrequest) (required by spec) · controller reads `bookId`
- Response `201 JSON {success: true, data: reviewService.createReview(…)}`.
- Service [reviewService.js 23](../src/services/reviewService.js#L23)
- Source [reviewController.js 5](../src/controllers/reviewController.js#L5) · [bookRoutes.js 11](../src/routes/bookRoutes.js#L11)

### PUT /api/books/{slug}/reviews/{reviewId}

Update book review.

- Access Bearer
- Request path `{slug}`, `{reviewId}` · `application/json` [ReviewRequest](#reviewrequest) (required by spec)
- Response `200 JSON {success: true, data: reviewService.updateReview(…)}`.
- Service [reviewService.js 36](../src/services/reviewService.js#L36)
- Source [reviewController.js 15](../src/controllers/reviewController.js#L15) · [bookRoutes.js 12](../src/routes/bookRoutes.js#L12)

### DELETE /api/books/{slug}/reviews/{reviewId}

Delete book review.

- Access Bearer
- Request path `{slug}`, `{reviewId}`
- Response `200 JSON reviewService.deleteReview(…)`.
- Service [reviewService.js 55](../src/services/reviewService.js#L55)
- Source [reviewController.js 25](../src/controllers/reviewController.js#L25) · [bookRoutes.js 13](../src/routes/bookRoutes.js#L13)

### POST /api/reviews

Create a review by book ID or slug.

- Access Bearer
- Request controller reads `book`, `bookId` · see [ReviewRequest](#reviewrequest) for rating and comment
- Response `201 JSON {success: true, data: reviewService.createReview(…)}`.
- Service [reviewService.js 23](../src/services/reviewService.js#L23)
- Source [reviewController.js 5](../src/controllers/reviewController.js#L5) · [reviewRoutes.js 9](../src/routes/reviewRoutes.js#L9)

### PUT /api/reviews/{id}

Edit a review by review ID.

- Access Bearer
- Request path `{id}` · body forwarded to service without a schema in OpenAPI · see [ReviewRequest](#reviewrequest) for rating and comment
- Response `200 JSON {success: true, data: reviewService.updateReview(…)}`.
- Service [reviewService.js 36](../src/services/reviewService.js#L36)
- Source [reviewController.js 15](../src/controllers/reviewController.js#L15) · [reviewRoutes.js 10](../src/routes/reviewRoutes.js#L10)

### DELETE /api/reviews/{id}

Delete a review by review ID.

- Access Bearer
- Request path `{id}`
- Response `200 JSON reviewService.deleteReview(…)`.
- Service [reviewService.js 55](../src/services/reviewService.js#L55)
- Source [reviewController.js 25](../src/controllers/reviewController.js#L25) · [reviewRoutes.js 11](../src/routes/reviewRoutes.js#L11)

### GET /api/search

Search books.

- Access Public
- Request query `q` (string), `page` (integer, default 1), `limit` (integer, default 10), `category` (string), `minPrice` (number), `maxPrice` (number), `format` (string), `minRating` (string), `sort` (string), `featured` (boolean), `bestseller` (boolean), `newRelease` (boolean)
- Response `200 JSON {success: true, data: result.data, pagination}`.
- Contract note Search and filters operate on the complete matching set before pagination.
- Service [catalogService.js 113](../src/services/catalogService.js#L113)
- Source [bookController.js 30](../src/controllers/bookController.js#L30) · [searchRoutes.js 5](../src/routes/searchRoutes.js#L5)


## Categories

### GET /api/categories

List categories.

- Access Public
- Request query `page` (integer, default 1), `limit` (integer, default 10), `featured` (boolean), `active` (boolean), `search` (string), `sort` (string)
- Response `200 JSON {success: true, data: array, pagination}`.
- Contract note Public list returns active categories by default and includes system-managed book counts.
- Service [categoryService.js 52](../src/services/categoryService.js#L52)
- Source [categoryController.js 7](../src/controllers/categoryController.js#L7) · [categoryRoutes.js 10](../src/routes/categoryRoutes.js#L10)

### GET /api/categories/{slug}/books

List books by category.

- Access Public
- Request path `{slug}` · query `page` (integer, default 1), `limit` (integer, default 10), `sort` (string)
- Response `200 JSON {success: true, data: result.books, category, pagination}`.
- Contract note Returns published books for an active category.
- Service [categoryService.js 66](../src/services/categoryService.js#L66)
- Source [categoryController.js 23](../src/controllers/categoryController.js#L23) · [categoryRoutes.js 11](../src/routes/categoryRoutes.js#L11)

### GET /api/categories/{slug}

Get category by slug.

- Access Public
- Request path `{slug}`
- Response `200 JSON {success: true, data: categoryService.getPublicCategory(…)}`.
- Contract note Only active categories are returned publicly.
- Service [categoryService.js 59](../src/services/categoryService.js#L59)
- Source [categoryController.js 15](../src/controllers/categoryController.js#L15) · [categoryRoutes.js 12](../src/routes/categoryRoutes.js#L12)


## Content

### GET /api/content

Get global CMS content.

- Access Public
- Request No request body or parameters declared.
- Response `200 JSON {success: true, data: content, …content}`.
- Service [contentService.js 224](../src/services/contentService.js#L224)
- Source [contentController.js 5](../src/controllers/contentController.js#L5) · [contentRoutes.js 6](../src/routes/contentRoutes.js#L6)


## Spotlights

### GET /api/spotlights

List active author spotlights.

- Access Public
- Request query `page` (integer, default 1), `limit` (integer, default 10)
- Response `200 JSON {success: true, data: result.data, pagination}`.
- Service [spotlightService.js 30](../src/services/spotlightService.js#L30)
- Source [spotlightController.js 17](../src/controllers/spotlightController.js#L17) · [spotlightRoutes.js 5](../src/routes/spotlightRoutes.js#L5)


## Contact

### POST /api/contact

Submit website contact request.

- Access Public
- Request `application/json` [ContactRequest](#contactrequest) (required by spec)
- Response `201 JSON {success: true, message, data: contactService.submit(…)}`.
- Service [contactService.js 25](../src/services/contactService.js#L25)
- Source [contactController.js 3](../src/controllers/contactController.js#L3) · [contactRoutes.js 6](../src/routes/contactRoutes.js#L6)

### POST /api/contact-requests

Submit website contact request alias.

- Access Public
- Request `application/json` [ContactRequest](#contactrequest) (required by spec)
- Response `201 JSON {success: true, message, data: contactService.submit(…)}`.
- Service [contactService.js 25](../src/services/contactService.js#L25)
- Source [contactController.js 3](../src/controllers/contactController.js#L3) · [contactRoutes.js 6](../src/routes/contactRoutes.js#L6)


## Author Applications

### POST /api/author-applications

Submit author application.

- Access Bearer
- Request `application/json` [AuthorApplicationRequest](#authorapplicationrequest) (required by spec)
- Response `201 JSON {success: true, application}`.
- Contract note Accepts optional penName, fullName, email, phone, bio, experience, and portfolioUrl. Missing fullName/email default to the authenticated account.
- Service [authorApplicationService.js 43](../src/services/authorApplicationService.js#L43)
- Source [authorApplicationController.js 8](../src/controllers/authorApplicationController.js#L8) · [authorApplicationRoutes.js 7](../src/routes/authorApplicationRoutes.js#L7)

### GET /api/author-applications/me

Get current user author application alias.

- Access Bearer
- Request No request body or parameters declared.
- Response `200 JSON {success: true, application}`.
- Contract note Compatibility alias for GET /api/users/me/author-application.
- Service [authorApplicationService.js 66](../src/services/authorApplicationService.js#L66)
- Source [authorApplicationController.js 17](../src/controllers/authorApplicationController.js#L17) · [authorApplicationRoutes.js 8](../src/routes/authorApplicationRoutes.js#L8)


## Admin Core

### GET /api/reviews

List reviews for moderation compatibility alias.

- Access admin
- Request query `page` (integer, default 1), `limit` (integer, default 10), `status` (string), `book` (string), `user` (string)
- Response `200 JSON {success: true, data: result.data, pagination}`.
- Service [reviewService.js 64](../src/services/reviewService.js#L64)
- Source [reviewController.js 34](../src/controllers/reviewController.js#L34) · [reviewRoutes.js 8](../src/routes/reviewRoutes.js#L8)

### GET /api/admin/analytics

Admin analytics summary.

- Access Admin
- Request No request body or parameters declared.
- Response `200 JSON {success: true, data: adminCoreService.getAnalytics(…)}`. Direct errors `500`.
- Service [adminCoreService.js 125](../src/services/adminCoreService.js#L125)
- Source [adminController.js 6](../src/controllers/adminController.js#L6) · [adminRoutes.js 56](../src/routes/adminRoutes.js#L56)

### GET /api/admin/stats

Get admin analytics using the stats alias.

- Access Admin
- Request No request body or parameters declared.
- Response `200 JSON {success: true, data: adminCoreService.getAnalytics(…)}`. Direct errors `500`.
- Service [adminCoreService.js 125](../src/services/adminCoreService.js#L125)
- Source [adminController.js 6](../src/controllers/adminController.js#L6) · [adminRoutes.js 57](../src/routes/adminRoutes.js#L57)

### GET /api/admin/author-applications

List author applications.

- Access Admin
- Request query `status` (string)
- Response `200 JSON {success: true, data: authorApplicationService.list(…)}`.
- Service [authorApplicationService.js 74](../src/services/authorApplicationService.js#L74)
- Source [authorApplicationController.js 26](../src/controllers/authorApplicationController.js#L26) · [adminRoutes.js 88](../src/routes/adminRoutes.js#L88)

### PUT /api/admin/author-applications/{id}/status

Approve or reject author application.

- Access Admin
- Request path `{id}` · `application/json` [AuthorApplicationStatusRequest](#authorapplicationstatusrequest) (required by spec)
- Response `200 JSON {success: true, data: authorApplicationService.updateStatus(…)}`.
- Service [authorApplicationService.js 81](../src/services/authorApplicationService.js#L81)
- Source [authorApplicationController.js 35](../src/controllers/authorApplicationController.js#L35) · [adminRoutes.js 89](../src/routes/adminRoutes.js#L89)

### GET /api/admin/reviews

List reviews for moderation.

- Access Admin
- Request query `page` (integer, default 1), `limit` (integer, default 10), `status` (string), `book` (string), `user` (string)
- Response `200 JSON {success: true, data: result.data, pagination}`.
- Service [reviewService.js 64](../src/services/reviewService.js#L64)
- Source [reviewController.js 34](../src/controllers/reviewController.js#L34) · [adminRoutes.js 90](../src/routes/adminRoutes.js#L90)

### PATCH /api/admin/reviews/{reviewId}/status

Moderate review.

- Access Admin
- Request path `{reviewId}` · `application/json` [ReviewModerationRequest](#reviewmoderationrequest) (required by spec)
- Response `200 JSON {success: true, data: reviewService.moderateReview(…)}`.
- OpenAPI uses the parameter label in `/api/admin/reviews/{id}/status`.
- Service [reviewService.js 80](../src/services/reviewService.js#L80)
- Source [reviewController.js 42](../src/controllers/reviewController.js#L42) · [adminRoutes.js 91](../src/routes/adminRoutes.js#L91)

### DELETE /api/admin/reviews/{id}

Delete review as admin.

- Access Admin
- Request path `{id}`
- Response `200 JSON reviewService.deleteReview(…)`.
- Service [reviewService.js 55](../src/services/reviewService.js#L55)
- Source [reviewController.js 25](../src/controllers/reviewController.js#L25) · [adminRoutes.js 92](../src/routes/adminRoutes.js#L92)

### GET /api/admin/orders

List orders.

- Access Admin
- Request query `page` (integer, default 1), `limit` (integer, default 10), `status` (string), `user` (string), `search` (string), `q` (string), `customer` (string), `sort` (string)
- Response `200 JSON {success: true, data: result.data, pagination}`.
- Service [adminCoreService.js 370](../src/services/adminCoreService.js#L370)
- Source [adminController.js 78](../src/controllers/adminController.js#L78) · [adminRoutes.js 131](../src/routes/adminRoutes.js#L131)

### PUT /api/admin/orders/{id}/status

Update order status.

- Access Admin
- Request path `{id}` · `application/json` [StatusUpdateRequest](#statusupdaterequest)
- Response `200 JSON {success: true, data: adminCoreService.updateOrderStatus(…)}`.
- Service [adminCoreService.js 408](../src/services/adminCoreService.js#L408)
- Source [adminController.js 90](../src/controllers/adminController.js#L90) · [adminRoutes.js 132](../src/routes/adminRoutes.js#L132)

### GET /api/admin/publish-requests

List publish requests.

- Access Admin
- Request query `page` (integer, default 1), `limit` (integer, default 10), `status` (string), `user` (string), `search` (string), `q` (string), `author` (string), `sort` (string)
- Response `200 JSON {success: true, data: result.data, pagination}`.
- Service [adminCoreService.js 420](../src/services/adminCoreService.js#L420)
- Source [adminController.js 102](../src/controllers/adminController.js#L102) · [adminRoutes.js 133](../src/routes/adminRoutes.js#L133)

### PUT /api/admin/publish-requests/{id}/status

Update publish request status.

- Access Admin
- Request path `{id}` · `application/json` [StatusUpdateRequest](#statusupdaterequest)
- Response `200 JSON {success: true, data: adminCoreService.updatePublishRequestStatus(…)}`.
- Service [adminCoreService.js 450](../src/services/adminCoreService.js#L450)
- Source [adminController.js 114](../src/controllers/adminController.js#L114) · [adminRoutes.js 134](../src/routes/adminRoutes.js#L134)

### POST /api/admin/publish-requests/{id}/request-changes

Request changes on publish request.

- Access Admin
- Request path `{id}` · `application/json` [EditorialReasonRequest](#editorialreasonrequest) (required by spec)
- Response `200 JSON {success: true, data: adminCoreService.requestChangesOnPublishRequest(…)}`.
- Service [adminCoreService.js 457](../src/services/adminCoreService.js#L457)
- Source [adminController.js 126](../src/controllers/adminController.js#L126) · [adminRoutes.js 135](../src/routes/adminRoutes.js#L135)

### POST /api/admin/publish-requests/{id}/reject

Reject publish request.

- Access Admin
- Request path `{id}` · `application/json` [EditorialReasonRequest](#editorialreasonrequest) (required by spec)
- Response `200 JSON {success: true, data: adminCoreService.rejectPublishRequest(…)}`.
- Service [adminCoreService.js 472](../src/services/adminCoreService.js#L472)
- Source [adminController.js 138](../src/controllers/adminController.js#L138) · [adminRoutes.js 136](../src/routes/adminRoutes.js#L136)

### POST /api/admin/publish-requests/{id}/approve

Approve publish request and publish book.

- Access Admin
- Request path `{id}` · `application/json` [EditorialNotesRequest](#editorialnotesrequest) (required by spec)
- Response `200 JSON {success: true, data: adminCoreService.approveAndPublishBook(…)}`.
- Service [adminCoreService.js 487](../src/services/adminCoreService.js#L487)
- Source [adminController.js 150](../src/controllers/adminController.js#L150) · [adminRoutes.js 137](../src/routes/adminRoutes.js#L137)

### GET /api/admin/books

List books.

- Access Admin
- Request query `page` (integer, default 1), `limit` (integer, default 10), `status` (string), `category` (string), `author` (string), `search` (string), `q` (string), `sort` (string), `isFeatured` (string), `isBestseller` (string), `isNewRelease` (string)
- Response `200 JSON {success: true, data: result.data, pagination}`.
- Contract note Admin inventory list. Returns draft, published, and archived books unless filtered. Supports pagination, search, and safe sort fields.
- Service [adminCoreService.js 153](../src/services/adminCoreService.js#L153)
- Source [adminController.js 18](../src/controllers/adminController.js#L18) · [adminRoutes.js 138](../src/routes/adminRoutes.js#L138)

### POST /api/admin/books

Create book.

- Access Admin
- Request `application/json` [AdminBookCreateRequest](#adminbookcreaterequest) (required by spec)
- Response `201 JSON {success: true, data: adminCoreService.createBook(…)}`.
- Contract note Book.slug is server-owned and generated from title. Book.mrp is canonical. Legacy price is accepted temporarily only as a synchronized compatibility alias.
- Service [adminCoreService.js 318](../src/services/adminCoreService.js#L318)
- Source [adminController.js 42](../src/controllers/adminController.js#L42) · [adminRoutes.js 138](../src/routes/adminRoutes.js#L138)

### GET /api/admin/books/{id}

Get book detail.

- Access Admin
- Request path `{id}`
- Response `200 JSON {success: true, data: adminCoreService.getBook(…)}`.
- Contract note Admin detail view by Mongo ID. Includes draft, published, and archived books with populated author and category.
- Service [adminCoreService.js 181](../src/services/adminCoreService.js#L181)
- Source [adminController.js 30](../src/controllers/adminController.js#L30) · [adminRoutes.js 139](../src/routes/adminRoutes.js#L139)

### PUT /api/admin/books/{id}

Update book.

- Access Admin
- Request path `{id}` · `application/json` [AdminBookUpdateRequest](#adminbookupdaterequest)
- Response `200 JSON {success: true, data: adminCoreService.updateBook(…)}`.
- Contract note Book.mrp is canonical. If both mrp and legacy price are supplied, they must match.
- Service [adminCoreService.js 358](../src/services/adminCoreService.js#L358)
- Source [adminController.js 54](../src/controllers/adminController.js#L54) · [adminRoutes.js 139](../src/routes/adminRoutes.js#L139)

### DELETE /api/admin/books/{id}

Delete book.

- Access Admin
- Request path `{id}`
- Response `200 JSON result`.
- Service [adminCoreService.js 364](../src/services/adminCoreService.js#L364)
- Source [adminController.js 66](../src/controllers/adminController.js#L66) · [adminRoutes.js 139](../src/routes/adminRoutes.js#L139)


## Orders

### POST /api/orders

Create order with payment, inventory, QR bridge.

- Access Bearer
- Request `application/json` [OrderCreateRequest](#ordercreaterequest) (required by spec)
- Response `201 JSON {success: true, data: {order, payment: {amount, upiUrl?, qrCodeDataUrl?}}}`. Uses published books and the canonical `Book.mrp`, with zero shipping and tax. Send the submitted checkout address, email and phone explicitly.
- Send an optional `Idempotency-Key` (1?128 ASCII letters, digits, or `._:-`) and reuse it with the same body after a timeout or uncertain response. A replay returns the saved order and may omit an expired or inactive QR. A different payload returns `409 CHECKOUT_IDEMPOTENCY_CONFLICT`. During a concurrent write, `409 CHECKOUT_RETRY_REQUIRED` calls for the same-key retry.
- Service [orderPaymentBridgeService.js 86](../src/services/orderPaymentBridgeService.js#L86)
- Source [orderController.js 8](../src/controllers/orderController.js#L8) · [orderRoutes.js 7](../src/routes/orderRoutes.js#L7)

### PUT /api/orders/{id}/verify-payment

Verify order payment reference.

- This reader operation submits the UTR for review. Successful admin approval via `POST /api/admin/operations/payments/{id}/approve` confirms the payment, deducts inventory, and adds purchased ebooks and audiobooks to the account's existing Library in the same transaction. The same confirmed payment cannot add duplicate ownership.
- Access Bearer
- Request path `{id}` · `application/json` [PaymentVerificationRequest](#paymentverificationrequest) (required by spec)
- Response `200 JSON {success: true, data: orderPaymentBridgeService.submitOrderUTR(…)}`. Direct errors `400`.
- Service [orderPaymentBridgeService.js 186](../src/services/orderPaymentBridgeService.js#L186)
- Source [orderController.js 65](../src/controllers/orderController.js#L65) · [orderRoutes.js 8](../src/routes/orderRoutes.js#L8)

### DELETE /api/orders/{id}

Cancel order.

- Access Bearer
- Request path `{id}`
- Response `200 JSON {success: true, data: orderService.cancelOrder(…)}`.
- Service [orderService.js 55](../src/services/orderService.js#L55)
- Source [orderController.js 87](../src/controllers/orderController.js#L87) · [orderRoutes.js 9](../src/routes/orderRoutes.js#L9)

### GET /api/orders/{id}/shipment

Get order shipment.

- Access Bearer
- Request path `{id}`
- Response `200 JSON {success: true, data: shipmentService.getShipmentByOrder(…)}`. Direct errors `404`.
- Service [shipmentService.js 275](../src/services/shipmentService.js#L275) · [orderService.js 46](../src/services/orderService.js#L46)
- Source [orderShipmentController.js 9](../src/controllers/orderShipmentController.js#L9) · [orderRoutes.js 10](../src/routes/orderRoutes.js#L10)

### GET /api/orders/{id}/tracking

Get order tracking.

- Access Bearer
- Request path `{id}`
- Response `200 JSON {success: true, data: shipmentService.getTracking(…)}`. Direct errors `404`.
- Service [shipmentService.js 279](../src/services/shipmentService.js#L279) · [shipmentService.js 275](../src/services/shipmentService.js#L275) · [orderService.js 46](../src/services/orderService.js#L46)
- Source [orderShipmentController.js 20](../src/controllers/orderShipmentController.js#L20) · [orderRoutes.js 11](../src/routes/orderRoutes.js#L11)

### GET /api/orders/track/{orderNumber}

Track an owned order by order number.

- Access Bearer for the owner or an admin. Missing authentication returns `401`. Another account receives `404`.
- Request path `{orderNumber}`
- Response `200 JSON {success: true, data: orderService.trackOrder(…)}`.
- Service [orderService.js 19](../src/services/orderService.js#L19)
- Source [orderController.js 53](../src/controllers/orderController.js#L53) · [orderRoutes.js 12](../src/routes/orderRoutes.js#L12)

### GET /api/orders/{id}

Get order by ID for its owner or an admin.

- Access Bearer
- Request path `{id}`
- Response `200 JSON {success: true, data: order}; owner or admin only`.
- Service [orderService.js 46](../src/services/orderService.js#L46)
- Source [orderController.js 42](../src/controllers/orderController.js#L42) · [orderRoutes.js 13](../src/routes/orderRoutes.js#L13)


## Admin Operations

### GET /api/admin/dashboard

Get admin operational dashboard overview.

- Access Admin
- Request No request body or parameters declared.
- Response `200 JSON {success: true, data: adminCoreService.getAdminDashboardOverview(…)}`.
- Contract note Returns actionable operational counts across applications, publish requests, verification queues, orders, and settlements.
- Service [adminCoreService.js 507](../src/services/adminCoreService.js#L507)
- Source [adminController.js 277](../src/controllers/adminController.js#L277) · [adminRoutes.js 55](../src/routes/adminRoutes.js#L55)

### GET /api/admin/operations/dashboard

Operations dashboard.

- Access Admin
- Request No request body or parameters declared.
- Response `200 JSON {success: true, data: adminOperationsService.dashboardSummary(…)}`.
- Service [adminOperationsService.js 285](../src/services/adminOperationsService.js#L285)
- Source [adminOperationsController.js 133](../src/controllers/adminOperationsController.js#L133) · [adminRoutes.js 99](../src/routes/adminRoutes.js#L99)

### GET /api/admin/operations/runtime-metrics

Get process runtime metrics.

- Access Admin
- Request No request body or parameters declared.
- Response `200 JSON {success: true, data: {startedAt, uptimeSeconds, requests: {total, inFlight, statusClasses, sampleSize, durationMs}, memoryBytes}}`.
- Counters are per process. `startedAt` is an ISO timestamp, `uptimeSeconds` is a whole number, and `durationMs` uses sampled milliseconds. `memoryBytes` contains byte counts. The required measurements can be zero.

```json
{"success":true,"data":{"startedAt":"2026-11-27T00:00:00.000Z","uptimeSeconds":15,"requests":{"total":2,"inFlight":0,"statusClasses":{"2xx":1,"3xx":0,"4xx":1,"5xx":0},"sampleSize":2,"durationMs":{"average":4,"p50":2,"p95":6,"p99":6}},"memoryBytes":{"rss":1048576,"heapTotal":524288,"heapUsed":262144,"external":0}}}
```
- Service [runtimeMetrics.js 36](../src/observability/runtimeMetrics.js#L36)
- Source [adminOperationsController.js 149](../src/controllers/adminOperationsController.js#L149) · [adminRoutes.js 100](../src/routes/adminRoutes.js#L100)

### GET /api/admin/operations/search

Global operations search.

- Access Admin
- Request query `q` (string), `type` (string), `page` (integer, default 1), `limit` (integer, default 10)
- Response `200 JSON {success: true, data: adminOperationsService.globalSearch(…)}`.
- Service [adminOperationsService.js 330](../src/services/adminOperationsService.js#L330)
- Source [adminOperationsController.js 141](../src/controllers/adminOperationsController.js#L141) · [adminRoutes.js 101](../src/routes/adminRoutes.js#L101)

### GET /api/admin/operations/payments

List payments.

- Access Admin
- Request query `status` (string), `page` (integer, default 1), `limit` (integer, default 10), `from` (string (date-time)), `to` (string (date-time))
- Response `200 JSON {success: true, data: adminOperationsService.listPayments(…)}`.
- Service [adminOperationsService.js 62](../src/services/adminOperationsService.js#L62)
- Source [adminOperationsController.js 29](../src/controllers/adminOperationsController.js#L29) · [adminRoutes.js 102](../src/routes/adminRoutes.js#L102)

### GET /api/admin/operations/payments/{id}

Payment detail.

- Access Admin
- Request path `{id}`
- Response `200 JSON {success: true, data: adminOperationsService.getPaymentDetail(…)}`.
- Service [adminOperationsService.js 81](../src/services/adminOperationsService.js#L81)
- Source [adminOperationsController.js 37](../src/controllers/adminOperationsController.js#L37) · [adminRoutes.js 103](../src/routes/adminRoutes.js#L103)

### POST /api/admin/operations/payments/{id}/approve

Approve payment.

- Access Admin
- Request path `{id}` · `application/json` [PaymentActionRequest](#paymentactionrequest)
- Response `200 JSON {success: true, data: adminOperationsService.approvePayment(…)}`.
- Service [adminOperationsService.js 130](../src/services/adminOperationsService.js#L130)
- Source [adminOperationsController.js 45](../src/controllers/adminOperationsController.js#L45) · [adminRoutes.js 104](../src/routes/adminRoutes.js#L104)

### POST /api/admin/operations/payments/{id}/reject

Reject payment.

- Access Admin
- Request path `{id}` · `application/json` [RejectPaymentRequest](#rejectpaymentrequest) (required by spec)
- Response `200 JSON {success: true, data: adminOperationsService.rejectPayment(…)}`.
- Service [adminOperationsService.js 152](../src/services/adminOperationsService.js#L152)
- Source [adminOperationsController.js 53](../src/controllers/adminOperationsController.js#L53) · [adminRoutes.js 105](../src/routes/adminRoutes.js#L105)

### POST /api/admin/operations/payments/{id}/cancel

Cancel payment intent.

- Access Admin
- Request path `{id}` · `application/json` [PaymentActionRequest](#paymentactionrequest)
- Response `200 JSON {success: true, data: adminOperationsService.cancelPaymentIntent(…)}`.
- Service [adminOperationsService.js 174](../src/services/adminOperationsService.js#L174)
- Source [adminOperationsController.js 61](../src/controllers/adminOperationsController.js#L61) · [adminRoutes.js 106](../src/routes/adminRoutes.js#L106)

### POST /api/admin/operations/payments/{id}/expire

Expire payment intent.

- Access Admin
- Request path `{id}` · `application/json` [PaymentActionRequest](#paymentactionrequest)
- Response `200 JSON {success: true, data: adminOperationsService.expirePayment(…)}`.
- Service [adminOperationsService.js 198](../src/services/adminOperationsService.js#L198)
- Source [adminOperationsController.js 69](../src/controllers/adminOperationsController.js#L69) · [adminRoutes.js 107](../src/routes/adminRoutes.js#L107)

### POST /api/admin/operations/payments/{id}/retry-verification

Retry payment verification.

- Access Admin
- Request path `{id}`
- Response `200 JSON {success: true, data: adminOperationsService.retryVerification(…)}`.
- Service [adminOperationsService.js 221](../src/services/adminOperationsService.js#L221)
- Source [adminOperationsController.js 77](../src/controllers/adminOperationsController.js#L77) · [adminRoutes.js 108](../src/routes/adminRoutes.js#L108)

### POST /api/admin/operations/payments/{id}/recreate-qr

Recreate payment QR.

- Access Admin
- Request path `{id}` · `application/json` [QRRegenerateRequest](#qrregeneraterequest)
- Response `200 JSON {success: true, data: adminOperationsService.recreateQR(…)}`.
- Service [adminOperationsService.js 225](../src/services/adminOperationsService.js#L225)
- Source [adminOperationsController.js 85](../src/controllers/adminOperationsController.js#L85) · [adminRoutes.js 109](../src/routes/adminRoutes.js#L109)

### GET /api/admin/operations/inventory/reservations

List inventory reservations.

- Access Admin
- Request query `status` (string), `order` (string), `payment` (string), `book` (string), `page` (integer, default 1), `limit` (integer, default 10), `from` (string (date-time)), `to` (string (date-time))
- Response `200 JSON {success: true, data: adminOperationsService.listReservations(…)}`.
- Service [adminOperationsService.js 243](../src/services/adminOperationsService.js#L243)
- Source [adminOperationsController.js 93](../src/controllers/adminOperationsController.js#L93) · [adminRoutes.js 110](../src/routes/adminRoutes.js#L110)

### GET /api/admin/operations/inventory/low-stock

List low stock books.

- Access Admin
- Request query `threshold` (integer), `page` (integer, default 1), `limit` (integer, default 10), `category` (string)
- Response `200 JSON {success: true, data: adminOperationsService.listLowStock(…)}`.
- Service [adminOperationsService.js 262](../src/services/adminOperationsService.js#L262)
- Source [adminOperationsController.js 101](../src/controllers/adminOperationsController.js#L101) · [adminRoutes.js 111](../src/routes/adminRoutes.js#L111)

### GET /api/admin/operations/ledger/payments

List payment ledger.

- Access Admin
- Request query `paymentId` (string), `orderId` (string), `userId` (string), `eventType` (string), `page` (integer, default 1), `limit` (integer, default 10), `from` (string (date-time)), `to` (string (date-time))
- Response `200 JSON {success: true, data: adminOperationsService.listPaymentLedger(…)}`.
- Service [adminOperationsService.js 266](../src/services/adminOperationsService.js#L266)
- Source [adminOperationsController.js 109](../src/controllers/adminOperationsController.js#L109) · [adminRoutes.js 112](../src/routes/adminRoutes.js#L112)

### GET /api/admin/operations/ledger/inventory

List inventory ledger.

- Access Admin
- Request query `reservation` (string), `order` (string), `payment` (string), `book` (string), `eventType` (string), `page` (integer, default 1), `limit` (integer, default 10), `from` (string (date-time)), `to` (string (date-time))
- Response `200 JSON {success: true, data: adminOperationsService.listInventoryLedger(…)}`.
- Service [adminOperationsService.js 270](../src/services/adminOperationsService.js#L270)
- Source [adminOperationsController.js 117](../src/controllers/adminOperationsController.js#L117) · [adminRoutes.js 113](../src/routes/adminRoutes.js#L113)

### GET /api/admin/operations/ledger/timeline

Combined ledger timeline.

- Access Admin
- Request query `orderId` (string), `paymentId` (string), `page` (integer, default 1), `limit` (integer, default 10), `from` (string (date-time)), `to` (string (date-time))
- Response `200 JSON {success: true, data: adminOperationsService.combinedTimeline(…)}`.
- Service [adminOperationsService.js 274](../src/services/adminOperationsService.js#L274)
- Source [adminOperationsController.js 125](../src/controllers/adminOperationsController.js#L125) · [adminRoutes.js 114](../src/routes/adminRoutes.js#L114)

### GET /api/admin/authors/{authorId}

Get admin author detail profile.

- Access Admin
- Request path `{authorId}`
- Response `200 JSON {success: true, data: adminCoreService.getAdminAuthorDetail(…)}`.
- Contract note Aggregates author user profile, application record, entitlement status, book counts, publish requests, and royalty metrics.
- Service [adminCoreService.js 556](../src/services/adminCoreService.js#L556)
- Source [adminController.js 286](../src/controllers/adminController.js#L286) · [adminRoutes.js 154](../src/routes/adminRoutes.js#L154)


## Admin Spotlights

### GET /api/admin/spotlights

List all author spotlights.

- Access Admin
- Request query `page` (integer, default 1), `limit` (integer, default 10), `isActive` (string), `search` (string)
- Response `200 JSON {success: true, data: result.data, pagination}`.
- Service [spotlightService.js 44](../src/services/spotlightService.js#L44)
- Source [spotlightController.js 24](../src/controllers/spotlightController.js#L24) · [adminRoutes.js 58](../src/routes/adminRoutes.js#L58)

### POST /api/admin/spotlights

Create author spotlight.

- Access Admin
- Request `multipart/form-data` [MultipartSpotlightCreateRequest](#multipartspotlightcreaterequest) (required by spec)
- Response `201 JSON {success: true, data: spotlightService.create(…)}`.
- Contract note Multipart image field. Accepts JPG, PNG, or WebP up to 10 MB.
- Service [spotlightService.js 103](../src/services/spotlightService.js#L103)
- Source [spotlightController.js 31](../src/controllers/spotlightController.js#L31) · [adminRoutes.js 59](../src/routes/adminRoutes.js#L59)

### PATCH /api/admin/spotlights/{id}

Update author spotlight.

- Access Admin
- Request path `{id}` · `multipart/form-data` [MultipartSpotlightUpdateRequest](#multipartspotlightupdaterequest)
- Response `200 JSON {success: true, data: result.spotlight}`.
- Contract note All fields are optional; a supplied image replaces the existing image.
- Service [spotlightService.js 111](../src/services/spotlightService.js#L111)
- Source [spotlightController.js 41](../src/controllers/spotlightController.js#L41) · [adminRoutes.js 60](../src/routes/adminRoutes.js#L60)

### DELETE /api/admin/spotlights/{id}

Archive author spotlight.

- Access Admin
- Request path `{id}`
- Response `200 JSON {success: true, data: spotlightService.archive(…)}`.
- Contract note Soft delete: sets isActive=false.
- Service [spotlightService.js 122](../src/services/spotlightService.js#L122)
- Source [spotlightController.js 54](../src/controllers/spotlightController.js#L54) · [adminRoutes.js 61](../src/routes/adminRoutes.js#L61)


## Admin Analytics

### GET /api/admin/analytics/dashboard

Analytics dashboard.

- Access Admin
- Request query `from` (string (date-time)), `to` (string (date-time)), `period` (daily / weekly / monthly / yearly)
- Response `200 JSON {success: true, data: analyticsService.dashboard(…)}`.
- Service [analyticsService.js 18](../src/services/analyticsService.js#L18)
- Source [adminAnalyticsController.js 6](../src/controllers/adminAnalyticsController.js#L6) · [adminRoutes.js 62](../src/routes/adminRoutes.js#L62)

### GET /api/admin/analytics/revenue

Revenue report.

- Access Admin
- Request query `from` (string (date-time)), `to` (string (date-time)), `period` (daily / weekly / monthly / yearly), `page` (integer, default 1), `limit` (integer, default 10)
- Response `200 JSON {success: true, data: analyticsService.revenue(…)}`.
- Service [analyticsService.js 31](../src/services/analyticsService.js#L31)
- Source [adminAnalyticsController.js 9](../src/controllers/adminAnalyticsController.js#L9) · [adminRoutes.js 63](../src/routes/adminRoutes.js#L63)

### GET /api/admin/analytics/books

Book sales report.

- Access Admin
- Request query `from` (string (date-time)), `to` (string (date-time)), `page` (integer, default 1), `limit` (integer, default 10), `sort` (string)
- Response `200 JSON {success: true, data: analyticsService.books(…)}`.
- Service [analyticsService.js 35](../src/services/analyticsService.js#L35)
- Source [adminAnalyticsController.js 12](../src/controllers/adminAnalyticsController.js#L12) · [adminRoutes.js 64](../src/routes/adminRoutes.js#L64)

### GET /api/admin/analytics/payments

Payment metrics.

- Access Admin
- Request query `from` (string (date-time)), `to` (string (date-time)), `page` (integer, default 1), `limit` (integer, default 10)
- Response `200 JSON {success: true, data: analyticsService.payments(…)}`.
- Service [analyticsService.js 44](../src/services/analyticsService.js#L44)
- Source [adminAnalyticsController.js 15](../src/controllers/adminAnalyticsController.js#L15) · [adminRoutes.js 65](../src/routes/adminRoutes.js#L65)

### GET /api/admin/analytics/inventory

Inventory metrics.

- Access Admin
- Request query `from` (string (date-time)), `to` (string (date-time)), `page` (integer, default 1), `limit` (integer, default 10)
- Response `200 JSON {success: true, data: analyticsService.inventory(…)}`.
- Service [analyticsService.js 48](../src/services/analyticsService.js#L48)
- Source [adminAnalyticsController.js 18](../src/controllers/adminAnalyticsController.js#L18) · [adminRoutes.js 66](../src/routes/adminRoutes.js#L66)

### GET /api/admin/analytics/shipments

Shipment metrics.

- Access Admin
- Request query `from` (string (date-time)), `to` (string (date-time)), `page` (integer, default 1), `limit` (integer, default 10)
- Response `200 JSON {success: true, data: analyticsService.shipments(…)}`.
- Service [analyticsService.js 52](../src/services/analyticsService.js#L52)
- Source [adminAnalyticsController.js 21](../src/controllers/adminAnalyticsController.js#L21) · [adminRoutes.js 67](../src/routes/adminRoutes.js#L67)

### GET /api/admin/analytics/customers

Customer metrics.

- Access Admin
- Request query `from` (string (date-time)), `to` (string (date-time)), `page` (integer, default 1), `limit` (integer, default 10)
- Response `200 JSON {success: true, data: analyticsService.customers(…)}`.
- Service [analyticsService.js 56](../src/services/analyticsService.js#L56)
- Source [adminAnalyticsController.js 24](../src/controllers/adminAnalyticsController.js#L24) · [adminRoutes.js 68](../src/routes/adminRoutes.js#L68)


## Admin Users

### GET /api/admin/users

List users.

- Access Admin
- Request query `page` (integer, default 1), `limit` (integer, default 10), `role` (string), `isActive` (string), `search` (string)
- Response `200 JSON {success: true, data: result.data, pagination}`.
- Service [adminCoreService.js 137](../src/services/adminCoreService.js#L137)
- Source [adminController.js 162](../src/controllers/adminController.js#L162) · [adminRoutes.js 69](../src/routes/adminRoutes.js#L69)

### POST /api/admin/users

Create user or invite author.

- Access Admin
- Request `application/json` [AdminUserCreateRequest](#adminusercreaterequest) (required by spec)
- Response `201 JSON {success: true, data: adminCoreService.createUser(…)}`.
- Contract note Password remains required for ordinary users. For role=author only, omitting password creates a seven-day set-password invitation and grants dashboard access when paid gating is enabled.
- Service [adminCoreService.js 193](../src/services/adminCoreService.js#L193)
- Source [adminController.js 185](../src/controllers/adminController.js#L185) · [adminRoutes.js 70](../src/routes/adminRoutes.js#L70)

### POST /api/admin/users/{id}/resend-invite

Resend author set-password invitation.

- Access Admin
- Request path `{id}`
- Response `200 JSON {success: true, data: adminCoreService.resendAuthorInvite(…)}`.
- Contract note Returns 409 after the author has set a password.
- Service [adminCoreService.js 251](../src/services/adminCoreService.js#L251)
- Source [adminController.js 194](../src/controllers/adminController.js#L194) · [adminRoutes.js 71](../src/routes/adminRoutes.js#L71)

### GET /api/admin/users/{id}

Get user.

- Access Admin
- Request path `{id}`
- Response `200 JSON {success: true, data: adminCoreService.getUser(…)}`.
- Service [adminCoreService.js 187](../src/services/adminCoreService.js#L187)
- Source [adminController.js 174](../src/controllers/adminController.js#L174) · [adminRoutes.js 72](../src/routes/adminRoutes.js#L72)

### PUT /api/admin/users/{id}

Update user.

- Access Admin
- Request path `{id}` · `application/json` [AdminUserUpdateRequest](#adminuserupdaterequest)
- Response `200 JSON {success: true, data: adminCoreService.updateUser(…)}`.
- Service [adminCoreService.js 282](../src/services/adminCoreService.js#L282)
- Source [adminController.js 205](../src/controllers/adminController.js#L205) · [adminRoutes.js 73](../src/routes/adminRoutes.js#L73)

### PATCH /api/admin/users/{id}

Partially update user compatibility alias.

- Access Admin
- Request path `{id}` · `application/json` [AdminUserUpdateRequest](#adminuserupdaterequest)
- Response `200 JSON {success: true, data: adminCoreService.updateUser(…)}`.
- Service [adminCoreService.js 282](../src/services/adminCoreService.js#L282)
- Source [adminController.js 205](../src/controllers/adminController.js#L205) · [adminRoutes.js 74](../src/routes/adminRoutes.js#L74)

### DELETE /api/admin/users/{id}

Deactivate user.

- Access Admin
- Request path `{id}`
- Response `200 JSON adminCoreService.deleteUser(…)`.
- Contract note Soft delete only: sets isActive=false to preserve orders, payments, books, and audit history. Admins cannot deactivate their own account through this endpoint.
- Service [adminCoreService.js 308](../src/services/adminCoreService.js#L308)
- Source [adminController.js 249](../src/controllers/adminController.js#L249) · [adminRoutes.js 75](../src/routes/adminRoutes.js#L75)

### PATCH /api/admin/users/{id}/role

Update user role.

- Access Admin
- Request path `{id}` · `application/json` [UserRoleRequest](#userrolerequest) (required by spec)
- Response `200 JSON {success: true, data: adminCoreService.updateUserRole(…)}`.
- Service [adminCoreService.js 265](../src/services/adminCoreService.js#L265)
- Source [adminController.js 216](../src/controllers/adminController.js#L216) · [adminRoutes.js 76](../src/routes/adminRoutes.js#L76)

### PUT /api/admin/users/{id}/role

Update user role alias.

- Access Admin
- Request path `{id}` · `application/json` [UserRoleRequest](#userrolerequest) (required by spec)
- Response `200 JSON {success: true, data: adminCoreService.updateUserRole(…)}`.
- Service [adminCoreService.js 265](../src/services/adminCoreService.js#L265)
- Source [adminController.js 216](../src/controllers/adminController.js#L216) · [adminRoutes.js 77](../src/routes/adminRoutes.js#L77)

### PATCH /api/admin/users/{id}/status

Update user active status.

- Access Admin
- Request path `{id}` · `application/json` [UserStatusRequest](#userstatusrequest) (required by spec)
- Response `200 JSON {success: true, data: adminCoreService.updateUserStatus(…)}`.
- Service [adminCoreService.js 273](../src/services/adminCoreService.js#L273)
- Source [adminController.js 227](../src/controllers/adminController.js#L227) · [adminRoutes.js 78](../src/routes/adminRoutes.js#L78)

### POST /api/admin/users/{id}/reset-password

Reset user password.

- Access Admin
- Request path `{id}` · `application/json` [ResetPasswordRequest](#resetpasswordrequest) (required by spec)
- Response `200 JSON {success: true, data: adminCoreService.resetUserPassword(…)}`.
- Service [adminCoreService.js 299](../src/services/adminCoreService.js#L299)
- Source [adminController.js 238](../src/controllers/adminController.js#L238) · [adminRoutes.js 79](../src/routes/adminRoutes.js#L79)

### GET /api/users

List users compatibility alias.

- Access admin
- Request query `page` (integer, default 1), `limit` (integer, default 10), `role` (string), `isActive` (string), `search` (string)
- Response `200 JSON {success: true, data: result.data, pagination}`.
- Service [adminCoreService.js 137](../src/services/adminCoreService.js#L137)
- Source [adminController.js 162](../src/controllers/adminController.js#L162) · [userRoutes.js 37](../src/routes/userRoutes.js#L37)


## Admin Content

### PUT /api/admin/content

Update global CMS content.

- Access Admin
- Request `application/json` [ContentUpdateRequest](#contentupdaterequest)
- Response `200 JSON {success: true, data: content, …content}`.
- Service [contentService.js 234](../src/services/contentService.js#L234)
- Source [contentController.js 23](../src/controllers/contentController.js#L23) · [adminRoutes.js 80](../src/routes/adminRoutes.js#L80)

### GET /api/admin/content

Get CMS content including admin-only fields.

- Access Admin
- Request No request body or parameters declared.
- Response `200 JSON {success: true, data: content, …content}`.
- Service [contentService.js 229](../src/services/contentService.js#L229)
- Source [contentController.js 14](../src/controllers/contentController.js#L14) · [adminRoutes.js 81](../src/routes/adminRoutes.js#L81)


## Admin Publishing

### GET /api/admin/publish-packages

List all publish packages.

- Access Admin
- Request query `page` (integer, default 1), `limit` (integer, default 10), `search` (string), `q` (string), `isActive` (string), `sort` (string)
- Response `200 JSON {success: true, data: result.items, pagination}`.
- Service [publishingService.js 52](../src/services/publishingService.js#L52)
- Source [publishController.js 40](../src/controllers/publishController.js#L40) · [adminRoutes.js 82](../src/routes/adminRoutes.js#L82)

### POST /api/admin/publish-packages

Create publish package.

- Access Admin
- Request `application/json` [PublishPackageCreateRequest](#publishpackagecreaterequest) (required by spec)
- Response `201 JSON {success: true, data: publishingService.createPackage(…)}`.
- Service [publishingService.js 69](../src/services/publishingService.js#L69)
- Source [publishController.js 57](../src/controllers/publishController.js#L57) · [adminRoutes.js 83](../src/routes/adminRoutes.js#L83)

### GET /api/admin/publish-packages/{id}

Get publish package.

- Access Admin
- Request path `{id}`
- Response `200 JSON {success: true, data: publishingService.getPackage(…)}`.
- Service [publishingService.js 62](../src/services/publishingService.js#L62)
- Source [publishController.js 49](../src/controllers/publishController.js#L49) · [adminRoutes.js 84](../src/routes/adminRoutes.js#L84)

### PUT /api/admin/publish-packages/{id}

Update publish package.

- Access Admin
- Request path `{id}` · `application/json` [PublishPackageUpdateRequest](#publishpackageupdaterequest)
- Response `200 JSON {success: true, data: publishingService.updatePackage(…)}`.
- Service [publishingService.js 76](../src/services/publishingService.js#L76)
- Source [publishController.js 65](../src/controllers/publishController.js#L65) · [adminRoutes.js 85](../src/routes/adminRoutes.js#L85)

### PATCH /api/admin/publish-packages/{id}

Partially update publish package.

- Access Admin
- Request path `{id}` · `application/json` [PublishPackageUpdateRequest](#publishpackageupdaterequest)
- Response `200 JSON {success: true, data: publishingService.updatePackage(…)}`.
- Service [publishingService.js 76](../src/services/publishingService.js#L76)
- Source [publishController.js 65](../src/controllers/publishController.js#L65) · [adminRoutes.js 86](../src/routes/adminRoutes.js#L86)

### DELETE /api/admin/publish-packages/{id}

Archive publish package.

- Access Admin
- Request path `{id}`
- Response `200 JSON {success: true, data: publishingService.archivePackage(…)}`.
- Contract note Soft deletion only: sets isActive=false so historical publish requests retain their package reference.
- Service [publishingService.js 90](../src/services/publishingService.js#L90)
- Source [publishController.js 73](../src/controllers/publishController.js#L73) · [adminRoutes.js 87](../src/routes/adminRoutes.js#L87)


## Admin Categories

### GET /api/admin/categories

List categories.

- Access Admin
- Request query `page` (integer, default 1), `limit` (integer, default 10), `featured` (boolean), `active` (boolean), `search` (string), `sort` (string)
- Response `200 JSON {success: true, data: array, pagination}`.
- Contract note Admin list can include inactive categories when active=false is supplied.
- Service [categoryService.js 72](../src/services/categoryService.js#L72)
- Source [categoryController.js 37](../src/controllers/categoryController.js#L37) · [adminRoutes.js 93](../src/routes/adminRoutes.js#L93)

### GET /api/admin/categories/{id}

Get category.

- Access Admin
- Request path `{id}`
- Response `200 JSON {success: true, data: categoryService.getAdminCategory(…)}`.
- Service [categoryService.js 76](../src/services/categoryService.js#L76)
- Source [categoryController.js 45](../src/controllers/categoryController.js#L45) · [adminRoutes.js 94](../src/routes/adminRoutes.js#L94)

### POST /api/admin/categories

Create category.

- Access Admin
- Request `application/json` [CategoryCreateRequest](#categorycreaterequest) (required by spec)
- Response `201 JSON {success: true, data: categoryService.createCategory(…)}`.
- Contract note Name and slug must be unique. Slug is generated from name when omitted.
- Service [categoryService.js 83](../src/services/categoryService.js#L83)
- Source [categoryController.js 53](../src/controllers/categoryController.js#L53) · [adminRoutes.js 95](../src/routes/adminRoutes.js#L95)

### PUT /api/admin/categories/{id}

Update category.

- Access Admin
- Request path `{id}` · `application/json` [CategoryUpdateRequest](#categoryupdaterequest)
- Response `200 JSON {success: true, data: categoryService.updateCategory(…)}`.
- Contract note bookCount is managed by the system and cannot be set through this payload.
- Service [categoryService.js 95](../src/services/categoryService.js#L95)
- Source [categoryController.js 61](../src/controllers/categoryController.js#L61) · [adminRoutes.js 96](../src/routes/adminRoutes.js#L96)

### PATCH /api/admin/categories/{id}/status

Update category status.

- Access Admin
- Request path `{id}` · `application/json` [CategoryStatusRequest](#categorystatusrequest) (required by spec)
- Response `200 JSON {success: true, data: categoryService.updateCategoryStatus(…)}`.
- Contract note Synchronizes active and legacy isActive fields.
- Service [categoryService.js 114](../src/services/categoryService.js#L114)
- Source [categoryController.js 69](../src/controllers/categoryController.js#L69) · [adminRoutes.js 97](../src/routes/adminRoutes.js#L97)

### DELETE /api/admin/categories/{id}

Soft delete category.

- Access Admin
- Request path `{id}`
- Response `200 JSON {success: true, data: categoryService.deleteCategory(…)}`.
- Contract note Soft delete only. Categories with active books return 409 conflict.
- Service [categoryService.js 130](../src/services/categoryService.js#L130)
- Source [categoryController.js 77](../src/controllers/categoryController.js#L77) · [adminRoutes.js 98](../src/routes/adminRoutes.js#L98)


## Admin Invoices

### GET /api/admin/invoices/search

Search invoices.

- Access Admin
- Request query `q` (string), `search` (string), `status` (string), `customer` (string), `order` (string), `payment` (string), `page` (integer, default 1), `limit` (integer, default 10), `from` (string (date-time)), `to` (string (date-time))
- Response `200 JSON {success: true, data: invoiceService.searchInvoices(…)}`.
- Service [invoiceService.js 196](../src/services/invoiceService.js#L196)
- Source [adminInvoiceController.js 37](../src/controllers/adminInvoiceController.js#L37) · [adminRoutes.js 115](../src/routes/adminRoutes.js#L115)

### GET /api/admin/invoices

List invoices.

- Access Admin
- Request query `status` (string), `customer` (string), `order` (string), `payment` (string), `page` (integer, default 1), `limit` (integer, default 10), `from` (string (date-time)), `to` (string (date-time))
- Response `200 JSON {success: true, data: invoiceService.listInvoices(…)}`.
- Service [invoiceService.js 192](../src/services/invoiceService.js#L192)
- Source [adminInvoiceController.js 23](../src/controllers/adminInvoiceController.js#L23) · [adminRoutes.js 116](../src/routes/adminRoutes.js#L116)

### GET /api/admin/invoices/{id}/download

Download invoice document.

- Access Admin
- Request path `{id}`
- Response `200 file attachment`.
- Service [invoiceService.js 177](../src/services/invoiceService.js#L177)
- Source [adminInvoiceController.js 69](../src/controllers/adminInvoiceController.js#L69) · [adminRoutes.js 117](../src/routes/adminRoutes.js#L117)

### GET /api/admin/invoices/{id}

Get invoice.

- Access Admin
- Request path `{id}`
- Response `200 JSON {success: true, data: invoiceService.getInvoice(…)}`.
- Service [invoiceService.js 173](../src/services/invoiceService.js#L173)
- Source [adminInvoiceController.js 54](../src/controllers/adminInvoiceController.js#L54) · [adminRoutes.js 118](../src/routes/adminRoutes.js#L118)


## Admin Notifications

### GET /api/admin/notifications/search

Search notifications.

- Access Admin
- Request query `q` (string), `search` (string), `status` (string), `channel` (string), `eventType` (string), `user` (string), `page` (integer, default 1), `limit` (integer, default 10), `from` (string (date-time)), `to` (string (date-time))
- Response `200 JSON {success: true, data: notificationService.searchNotifications(…)}`.
- Service [notificationService.js 188](../src/services/notificationService.js#L188)
- Source [adminNotificationController.js 33](../src/controllers/adminNotificationController.js#L33) · [adminRoutes.js 119](../src/routes/adminRoutes.js#L119)

### GET /api/admin/notifications

List notifications.

- Access Admin
- Request query `status` (string), `channel` (string), `eventType` (string), `user` (string), `page` (integer, default 1), `limit` (integer, default 10), `from` (string (date-time)), `to` (string (date-time))
- Response `200 JSON {success: true, data: notificationService.listNotifications(…)}`.
- Service [notificationService.js 184](../src/services/notificationService.js#L184)
- Source [adminNotificationController.js 23](../src/controllers/adminNotificationController.js#L23) · [adminRoutes.js 120](../src/routes/adminRoutes.js#L120)

### GET /api/admin/notifications/{id}

Get notification.

- Access Admin
- Request path `{id}`
- Response `200 JSON {success: true, data: notificationService.getNotification(…)}`.
- Service [notificationService.js 180](../src/services/notificationService.js#L180)
- Source [adminNotificationController.js 46](../src/controllers/adminNotificationController.js#L46) · [adminRoutes.js 121](../src/routes/adminRoutes.js#L121)

### POST /api/admin/notifications/{id}/retry

Retry failed notification.

- Access Admin
- Request path `{id}` · `application/json` [NotificationRetryRequest](#notificationretryrequest)
- Response `200 JSON {success: true, data: notificationService.retryNotification(…)}`.
- Service [notificationService.js 148](../src/services/notificationService.js#L148)
- Source [adminNotificationController.js 56](../src/controllers/adminNotificationController.js#L56) · [adminRoutes.js 122](../src/routes/adminRoutes.js#L122)


## Admin Shipments

### GET /api/admin/shipments/search

Search shipments.

- Access Admin
- Request query `q` (string), `search` (string), `status` (string), `customer` (string), `order` (string), `payment` (string), `invoice` (string), `page` (integer, default 1), `limit` (integer, default 10), `from` (string (date-time)), `to` (string (date-time))
- Response `200 JSON {success: true, data: shipmentService.searchShipments(…)}`.
- Service [shipmentService.js 291](../src/services/shipmentService.js#L291)
- Source [adminShipmentController.js 36](../src/controllers/adminShipmentController.js#L36) · [adminRoutes.js 123](../src/routes/adminRoutes.js#L123)

### GET /api/admin/shipments/couriers

List courier capabilities.

- Access Admin
- Request No request body or parameters declared.
- Response `200 JSON {success: true, data: [{provider, name, mode, available, supportsAutomaticBooking, supportsManualTracking, status}]}`.
- Contract note Only providers with available=true may be presented as configured. External providers remain NOT_CONFIGURED until credentials and adapters are implemented.
- Service [courierCatalogService.js 13](../src/services/courierCatalogService.js#L13)
- Source [adminShipmentController.js 98](../src/controllers/adminShipmentController.js#L98) · [adminRoutes.js 124](../src/routes/adminRoutes.js#L124)

### GET /api/admin/shipments

List shipments.

- Access Admin
- Request query `status` (string), `customer` (string), `order` (string), `payment` (string), `invoice` (string), `page` (integer, default 1), `limit` (integer, default 10), `from` (string (date-time)), `to` (string (date-time))
- Response `200 JSON {success: true, data: shipmentService.listShipments(…)}`.
- Service [shipmentService.js 287](../src/services/shipmentService.js#L287)
- Source [adminShipmentController.js 28](../src/controllers/adminShipmentController.js#L28) · [adminRoutes.js 125](../src/routes/adminRoutes.js#L125)

### GET /api/admin/shipments/{id}/tracking

Get shipment tracking.

- Access Admin
- Request path `{id}`
- Response `200 JSON {success: true, data: shipmentService.getTracking(…)}`.
- Service [shipmentService.js 279](../src/services/shipmentService.js#L279)
- Source [adminShipmentController.js 90](../src/controllers/adminShipmentController.js#L90) · [adminRoutes.js 126](../src/routes/adminRoutes.js#L126)

### GET /api/admin/shipments/{id}

Get shipment.

- Access Admin
- Request path `{id}`
- Response `200 JSON {success: true, data: shipmentService.getShipment(…)}`.
- Service [shipmentService.js 271](../src/services/shipmentService.js#L271)
- Source [adminShipmentController.js 47](../src/controllers/adminShipmentController.js#L47) · [adminRoutes.js 127](../src/routes/adminRoutes.js#L127)

### POST /api/admin/shipments/{id}/assign-courier

Assign or correct courier tracking.

- Access Admin
- Request path `{id}` · `application/json` [CourierAssignRequest](#courierassignrequest) (required by spec)
- Response `200 JSON {success: true, data: shipmentService.assignCourier(…)}`.
- Contract note For PICKED_UP, IN_TRANSIT, or OUT_FOR_DELIVERY shipments, updates tracking without changing shipment status and appends TRACKING_UPDATED.
- Service [shipmentService.js 160](../src/services/shipmentService.js#L160)
- Source [adminShipmentController.js 55](../src/controllers/adminShipmentController.js#L55) · [adminRoutes.js 128](../src/routes/adminRoutes.js#L128)

### POST /api/admin/shipments/{id}/update-status

Update shipment status.

- Access Admin
- Request path `{id}` · `application/json` [StatusUpdateRequest](#statusupdaterequest)
- Response `200 JSON {success: true, data: shipmentService.updateStatus(…)}`.
- Service [shipmentService.js 208](../src/services/shipmentService.js#L208)
- Source [adminShipmentController.js 66](../src/controllers/adminShipmentController.js#L66) · [adminRoutes.js 129](../src/routes/adminRoutes.js#L129)

### POST /api/admin/shipments/{id}/cancel

Cancel shipment.

- Access Admin
- Request path `{id}` · `application/json` [ShipmentCancelRequest](#shipmentcancelrequest)
- Response `200 JSON {success: true, data: shipmentService.cancelShipment(…)}`.
- Service [shipmentService.js 237](../src/services/shipmentService.js#L237)
- Source [adminShipmentController.js 77](../src/controllers/adminShipmentController.js#L77) · [adminRoutes.js 130](../src/routes/adminRoutes.js#L130)


## Admin Author Access

### GET /api/admin/author-access/plans

List author access plans.

- Access Admin
- Request No request body or parameters declared.
- Response `200 JSON {success: true, data: authorAccessRepository.findPlans(…)}`.
- Source [adminAuthorAccessController.js 4](../src/controllers/adminAuthorAccessController.js#L4) · [adminRoutes.js 143](../src/routes/adminRoutes.js#L143)

### POST /api/admin/author-access/plans

Create author access plan.

- Access Admin
- Request `application/json` [AuthorAccessPlanRequest](#authoraccessplanrequest) (required by spec)
- Response `201 JSON {success: true, data: authorAccessService.adminConfigurePlan(…)}`.
- Service [authorAccessService.js 476](../src/services/authorAccessService.js#L476)
- Source [adminAuthorAccessController.js 16](../src/controllers/adminAuthorAccessController.js#L16) · [adminRoutes.js 144](../src/routes/adminRoutes.js#L144)

### PUT /api/admin/author-access/plans/{id}

Update author access plan.

- Access Admin
- Request path `{id}` · `application/json` [AuthorAccessPlanRequest](#authoraccessplanrequest) (required by spec)
- Response `200 JSON {success: true, data: authorAccessService.adminConfigurePlan(…)}`.
- Service [authorAccessService.js 476](../src/services/authorAccessService.js#L476)
- Source [adminAuthorAccessController.js 28](../src/controllers/adminAuthorAccessController.js#L28) · [adminRoutes.js 145](../src/routes/adminRoutes.js#L145)

### POST /api/admin/author-access/plans/{id}/activate

Activate author access plan.

- Access Admin
- Request path `{id}`
- Response `200 JSON {success: true, data: authorAccessService.adminConfigurePlan(…)}`.
- Service [authorAccessService.js 476](../src/services/authorAccessService.js#L476)
- Source [adminAuthorAccessController.js 40](../src/controllers/adminAuthorAccessController.js#L40) · [adminRoutes.js 146](../src/routes/adminRoutes.js#L146)

### POST /api/admin/author-access/plans/{id}/archive

Archive author access plan.

- Access Admin
- Request path `{id}`
- Response `200 JSON {success: true, data: authorAccessService.adminConfigurePlan(…)}`.
- Service [authorAccessService.js 476](../src/services/authorAccessService.js#L476)
- Source [adminAuthorAccessController.js 52](../src/controllers/adminAuthorAccessController.js#L52) · [adminRoutes.js 147](../src/routes/adminRoutes.js#L147)

### GET /api/admin/author-access/purchases

List author access purchases.

- Access Admin
- Request query `status` (string), `userId` (string), `page` (integer, default 1), `limit` (integer, default 10)
- Response `200 JSON {success: true, data: authorAccessRepository.findPurchases(…)}`.
- Source [adminAuthorAccessController.js 64](../src/controllers/adminAuthorAccessController.js#L64) · [adminRoutes.js 148](../src/routes/adminRoutes.js#L148)

### GET /api/admin/author-access/entitlements

List author entitlements.

- Access Admin
- Request query `status` (string), `userId` (string), `page` (integer, default 1), `limit` (integer, default 10)
- Response `200 JSON {success: true, data: authorAccessRepository.findEntitlements(…)}`.
- Source [adminAuthorAccessController.js 82](../src/controllers/adminAuthorAccessController.js#L82) · [adminRoutes.js 149](../src/routes/adminRoutes.js#L149)

### POST /api/admin/author-access/entitlements/grant

Admin manual grant author dashboard access.

- Access Admin
- Request `application/json` [AuthorAccessGrantRequest](#authoraccessgrantrequest) (required by spec)
- Response `200 JSON {success: true, data: authorAccessService.adminGrantEntitlement(…)}`. Direct errors `400`.
- Service [authorAccessService.js 393](../src/services/authorAccessService.js#L393)
- Source [adminAuthorAccessController.js 100](../src/controllers/adminAuthorAccessController.js#L100) · [adminRoutes.js 150](../src/routes/adminRoutes.js#L150)

### POST /api/admin/author-access/entitlements/{userId}/revoke

Admin revoke author dashboard access.

- Access Admin
- Request path `{userId}` · `application/json` [AuthorAccessReasonRequest](#authoraccessreasonrequest) (required by spec) · controller reads `userId`
- Response `200 JSON {success: true, data: authorAccessService.adminRevokeEntitlement(…)}`. Direct errors `400`.
- Service [authorAccessService.js 433](../src/services/authorAccessService.js#L433)
- Source [adminAuthorAccessController.js 121](../src/controllers/adminAuthorAccessController.js#L121) · [adminRoutes.js 151](../src/routes/adminRoutes.js#L151)

### POST /api/admin/author-access/entitlements/{userId}/restore

Admin restore author dashboard access.

- Access Admin
- Request path `{userId}` · `application/json` [AuthorAccessReasonRequest](#authoraccessreasonrequest) (required by spec) · controller reads `userId`
- Response `200 JSON {success: true, data: authorAccessService.adminRestoreEntitlement(…)}`. Direct errors `400`.
- Service [authorAccessService.js 455](../src/services/authorAccessService.js#L455)
- Source [adminAuthorAccessController.js 143](../src/controllers/adminAuthorAccessController.js#L143) · [adminRoutes.js 152](../src/routes/adminRoutes.js#L152)

### GET /api/admin/authors/{authorId}/dashboard

Admin inspect author dashboard metrics.

- Access Admin
- Request path `{authorId}`
- Response `200 JSON {success: true, data: authorDashboardService.getDashboardSummary(…)}`.
- Service [authorDashboardService.js 25](../src/services/authorDashboardService.js#L25)
- Source [adminController.js 259](../src/controllers/adminController.js#L259) · [adminRoutes.js 155](../src/routes/adminRoutes.js#L155)

### GET /api/admin/authors/{authorId}/royalties

Admin inspect author royalty history.

- Access Admin
- Request path `{authorId}` · query `page` (integer, default 1), `limit` (integer, default 10), `bookId` (string), `from` (string (date-time)), `to` (string (date-time))
- Response `200 JSON {success: true, data: authorDashboardService.getAuthorRoyaltyHistory(…)}`.
- Service [authorDashboardService.js 234](../src/services/authorDashboardService.js#L234)
- Source [adminController.js 268](../src/controllers/adminController.js#L268) · [adminRoutes.js 156](../src/routes/adminRoutes.js#L156)


## Manual Royalties

### POST /api/admin/manual-royalties

Record an informational publisher royalty statement.

- Access Admin
- Request `application/json` [ManualRoyaltyCreateRequest](#manualroyaltycreaterequest) (required by spec)
- Response `201 JSON {success: true, data: manualRoyaltyService.createStatement(…)}`.
- Contract note Informational only; does not affect balances, settlements, or payouts.
- Service [manualRoyaltyService.js 23](../src/services/manualRoyaltyService.js#L23)
- Source [manualRoyaltyController.js 5](../src/controllers/manualRoyaltyController.js#L5) · [adminRoutes.js 161](../src/routes/adminRoutes.js#L161)

### GET /api/admin/manual-royalties

List manual royalty statements.

- Access Admin
- Request query `authorId` (string), `page` (integer, default 1), `limit` (integer, default 10), `from` (string (date-time)), `to` (string (date-time))
- Response `200 JSON {success: true, data: result.data, pagination}`.
- Service [manualRoyaltyService.js 91](../src/services/manualRoyaltyService.js#L91)
- Source [manualRoyaltyController.js 11](../src/controllers/manualRoyaltyController.js#L11) · [adminRoutes.js 162](../src/routes/adminRoutes.js#L162)

### GET /api/admin/manual-royalties/{id}

Get a manual royalty statement.

- Access Admin
- Request path `{id}`
- Response `200 JSON {success: true, data: manualRoyaltyService.getStatement(…)}`.
- Service [manualRoyaltyService.js 113](../src/services/manualRoyaltyService.js#L113)
- Source [manualRoyaltyController.js 18](../src/controllers/manualRoyaltyController.js#L18) · [adminRoutes.js 163](../src/routes/adminRoutes.js#L163)

### POST /api/admin/manual-royalties/{id}/void

Void a manual royalty statement.

- Access Admin
- Request path `{id}` · `application/json` [ManualRoyaltyVoidRequest](#manualroyaltyvoidrequest) (required by spec)
- Response `200 JSON {success: true, data: manualRoyaltyService.voidStatement(…)}`.
- Service [manualRoyaltyService.js 120](../src/services/manualRoyaltyService.js#L120)
- Source [manualRoyaltyController.js 24](../src/controllers/manualRoyaltyController.js#L24) · [adminRoutes.js 164](../src/routes/adminRoutes.js#L164)

### GET /api/authors/me/manual-royalties

List the authenticated author publisher statements.

- Access Bearer
- Request query `page` (integer, default 1), `limit` (integer, default 10)
- Response `200 JSON {success: true, data: result.data, pagination}`.
- Service [manualRoyaltyService.js 107](../src/services/manualRoyaltyService.js#L107)
- Source [manualRoyaltyController.js 30](../src/controllers/manualRoyaltyController.js#L30) · [authorRoutes.js 82](../src/routes/authorRoutes.js#L82)


## Royalty Settlements

### GET /api/admin/royalty-settlements/reconcile

Reconcile royalty settlements and payouts.

- Access Admin
- Request No request body or parameters declared.
- Response `200 JSON {success: true, data: royaltySettlementService.reconcileSettlements(…)}`.
- Service [royaltySettlementService.js 278](../src/services/royaltySettlementService.js#L278)
- Source [royaltySettlementController.js 55](../src/controllers/royaltySettlementController.js#L55) · [adminRoutes.js 166](../src/routes/adminRoutes.js#L166)

### POST /api/admin/royalty-settlements/preview

Preview royalty settlement batch.

- Access Admin
- Request `application/json` [SettlementPreviewRequest](#settlementpreviewrequest) (required by spec)
- Response `200 JSON {success: true, data: royaltySettlementService.previewSettlement(…)}`. Direct errors `400`.
- Service [royaltySettlementService.js 19](../src/services/royaltySettlementService.js#L19)
- Source [royaltySettlementController.js 8](../src/controllers/royaltySettlementController.js#L8) · [adminRoutes.js 167](../src/routes/adminRoutes.js#L167)

### POST /api/admin/royalty-settlements

Create draft royalty settlement batch.

- Access Admin
- Request `application/json` [SettlementCreateRequest](#settlementcreaterequest) (required by spec)
- Response `201 JSON {success: true, data: royaltySettlementService.createDraftSettlement(…)}`.
- Service [royaltySettlementService.js 50](../src/services/royaltySettlementService.js#L50)
- Source [royaltySettlementController.js 17](../src/controllers/royaltySettlementController.js#L17) · [adminRoutes.js 168](../src/routes/adminRoutes.js#L168)

### GET /api/admin/royalty-settlements

List royalty settlements for admin.

- Access Admin
- Request query `authorId` (string), `status` (string), `page` (integer, default 1), `limit` (integer, default 10)
- Response `200 JSON {success: true, …result}`.
- Service [royaltySettlementService.js 255](../src/services/royaltySettlementService.js#L255)
- Source [royaltySettlementController.js 23](../src/controllers/royaltySettlementController.js#L23) · [adminRoutes.js 169](../src/routes/adminRoutes.js#L169)

### GET /api/admin/royalty-settlements/{id}

Get settlement detail for admin.

- Access Admin
- Request path `{id}`
- Response `200 JSON {success: true, data: royaltySettlementService.getSettlementDetail(…)}`.
- Service [royaltySettlementService.js 210](../src/services/royaltySettlementService.js#L210)
- Source [royaltySettlementController.js 28](../src/controllers/royaltySettlementController.js#L28) · [adminRoutes.js 170](../src/routes/adminRoutes.js#L170)

### POST /api/admin/royalty-settlements/{id}/approve

Approve draft royalty settlement batch.

- Access Admin
- Request path `{id}`
- Response `200 JSON {success: true, data: royaltySettlementService.approveSettlement(…)}`.
- Contract note Atomically locks source sale lines at database level via unique claim index.
- Service [royaltySettlementService.js 96](../src/services/royaltySettlementService.js#L96)
- Source [royaltySettlementController.js 33](../src/controllers/royaltySettlementController.js#L33) · [adminRoutes.js 171](../src/routes/adminRoutes.js#L171)

### POST /api/admin/royalty-settlements/{id}/mark-paid

Record manual payout for approved settlement.

- Access Admin
- Request path `{id}` · `application/json` [SettlementMarkPaidRequest](#settlementmarkpaidrequest) (required by spec)
- Response `200 JSON {success: true, data: royaltySettlementService.markPaid(…)}`.
- Contract note Requires manual transaction reference. Amount is server-owned.
- Service [royaltySettlementService.js 124](../src/services/royaltySettlementService.js#L124)
- Source [royaltySettlementController.js 38](../src/controllers/royaltySettlementController.js#L38) · [adminRoutes.js 172](../src/routes/adminRoutes.js#L172)

### POST /api/admin/royalty-settlements/{id}/cancel

Cancel royalty settlement batch.

- Access Admin
- Request path `{id}` · `application/json` [SettlementCancelRequest](#settlementcancelrequest) (required by spec)
- Response `200 JSON {success: true, data: royaltySettlementService.cancelSettlement(…)}`.
- Service [royaltySettlementService.js 182](../src/services/royaltySettlementService.js#L182)
- Source [royaltySettlementController.js 49](../src/controllers/royaltySettlementController.js#L49) · [adminRoutes.js 173](../src/routes/adminRoutes.js#L173)

### GET /api/authors/me/royalty-settlements

List author royalty settlements.

- Access Bearer
- Request query `page` (integer, default 1), `limit` (integer, default 10)
- Response `200 JSON {success: true, …result}`.
- Contract note Uses canonical author dashboard authorization gate.
- Service [royaltySettlementService.js 231](../src/services/royaltySettlementService.js#L231)
- Source [royaltySettlementController.js 60](../src/controllers/royaltySettlementController.js#L60) · [authorRoutes.js 83](../src/routes/authorRoutes.js#L83)

### GET /api/authors/me/royalty-settlements/{id}

Get author settlement detail.

- Access Bearer
- Request path `{id}`
- Response `200 JSON {success: true, data: royaltySettlementService.getSettlementDetail(…)}`.
- Contract note Uses canonical author dashboard authorization gate.
- Service [royaltySettlementService.js 210](../src/services/royaltySettlementService.js#L210)
- Source [royaltySettlementController.js 66](../src/controllers/royaltySettlementController.js#L66) · [authorRoutes.js 84](../src/routes/authorRoutes.js#L84)


## Uploads

### POST /api/uploads/image

Upload image.

- Access Bearer
- Request `multipart/form-data` [MultipartImageRequest](#multipartimagerequest) (required by spec)
- Response `200 JSON {success: true, data: {url}}`. Direct errors `400`, `500`.
- Contract note Multipart field: image. Allowed: jpg, jpeg, png, webp, gif. Default max size: 25MB. Requires CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET.
- Source [uploadController.js 6](../src/controllers/uploadController.js#L6) · [uploadsRoutes.js 8](../src/routes/uploadsRoutes.js#L8)

### POST /api/uploads/document

Upload document.

- Access Bearer
- Request `multipart/form-data` [MultipartDocumentRequest](#multipartdocumentrequest) (required by spec)
- Response `200 JSON {success: true, data: {url}}`. Direct errors `400`, `500`.
- Contract note Multipart field: document. Allowed: pdf, doc, docx. Default max size: 25MB. Requires CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET.
- Source [uploadController.js 35](../src/controllers/uploadController.js#L35) · [uploadsRoutes.js 9](../src/routes/uploadsRoutes.js#L9)

### POST /api/uploads/publishing-document

Upload publishing manuscript document.

- Access author / admin
- Request `multipart/form-data` [MultipartDocumentRequest](#multipartdocumentrequest) (required by spec)
- Response `200 JSON {success: true, data: {url}}`. Direct errors `400`, `500`.
- Contract note Multipart field: document. Allowed: pdf, doc, docx. Default max size: 25MB. Requires Cloudinary configuration.
- Source [uploadController.js 35](../src/controllers/uploadController.js#L35) · [uploadsRoutes.js 11](../src/routes/uploadsRoutes.js#L11)

### POST /api/uploads/publishing-image

Upload publishing cover image.

- Access author / admin
- Request `multipart/form-data` [MultipartImageRequest](#multipartimagerequest) (required by spec)
- Response `200 JSON {success: true, data: {url}}`. Direct errors `400`, `500`.
- Contract note Multipart field: image. Allowed: jpg, jpeg, png, webp, gif. Default max size: 25MB. Requires Cloudinary configuration.
- Source [uploadController.js 6](../src/controllers/uploadController.js#L6) · [uploadsRoutes.js 12](../src/routes/uploadsRoutes.js#L12)


## Users

### GET /api/users/me/context

Get current user session context & capabilities.

- Access Bearer
- Request No request body or parameters declared.
- Response `200 JSON {success: true, data: userContextService.getUserContext(…)}`.
- Contract note Returns user profile, capabilities, states, and features.paidAuthorDashboardAccess. When paidAuthorDashboardAccess=false, approved authors receive canAccessAuthorDashboard=true without fake entitlement records.
- Service [userContextService.js 8](../src/services/userContextService.js#L8)
- Source [userController.js 7](../src/controllers/userController.js#L7) · [userRoutes.js 38](../src/routes/userRoutes.js#L38)

### GET /api/users/me

Get current user profile.

- Access Bearer
- Request No request body or parameters declared.
- Response `200 JSON {success: true, data: userService.getProfile(…)}`.
- Service [userService.js 105](../src/services/userService.js#L105)
- Source [userController.js 19](../src/controllers/userController.js#L19) · [userRoutes.js 39](../src/routes/userRoutes.js#L39)

### PUT /api/users/me

Update current user profile alias.

- Access Bearer
- Request `application/json` [UserUpdateRequest](#userupdaterequest)
- Response `200 JSON {success: true, data: userService.updateProfile(…)}`.
- Service [userService.js 147](../src/services/userService.js#L147)
- Source [userController.js 71](../src/controllers/userController.js#L71) · [userRoutes.js 40](../src/routes/userRoutes.js#L40)

### PATCH /api/users/me

Update current user profile alias.

- Access Bearer
- Request `application/json` [UserUpdateRequest](#userupdaterequest)
- Response `200 JSON {success: true, data: userService.updateProfile(…)}`.
- Service [userService.js 147](../src/services/userService.js#L147)
- Source [userController.js 71](../src/controllers/userController.js#L71) · [userRoutes.js 41](../src/routes/userRoutes.js#L41)

### GET /api/users/me/addresses

List current user saved delivery addresses.

- Access Bearer
- Request No request body or parameters declared.
- Response `200 JSON {success: true, data: userService.getSavedAddresses(…)}`.
- Service [userService.js 133](../src/services/userService.js#L133)
- Source [userController.js 39](../src/controllers/userController.js#L39) · [userRoutes.js 42](../src/routes/userRoutes.js#L42)

### PUT /api/users/me/addresses

Replace current user saved delivery addresses.

- Access Bearer
- Request `application/json` [SavedAddressesRequest](#savedaddressesrequest) (required by spec)
- Response `200 JSON {success: true, data: userService.replaceSavedAddresses(…)}`.
- Contract note Uses the checkout shipping-address fields. Maximum 10 addresses; exactly one default is selected when the list is non-empty.
- Service [userService.js 139](../src/services/userService.js#L139)
- Source [userController.js 47](../src/controllers/userController.js#L47) · [userRoutes.js 43](../src/routes/userRoutes.js#L43)

### GET /api/users/me/author-application

Get current user author application.

- Access Bearer
- Request No request body or parameters declared.
- Response `200 JSON {success: true, application}`.
- Service [authorApplicationService.js 66](../src/services/authorApplicationService.js#L66)
- Source [authorApplicationController.js 17](../src/controllers/authorApplicationController.js#L17) · [userRoutes.js 45](../src/routes/userRoutes.js#L45)

### GET /api/users/{id}/stats

Get user stats.

- Access Bearer
- Request path `{id}`
- Response `200 JSON {success: true, data: userService.getStats(…)}`.
- Service [userService.js 122](../src/services/userService.js#L122)
- Source [userController.js 30](../src/controllers/userController.js#L30) · [userRoutes.js 47](../src/routes/userRoutes.js#L47)

### PUT /api/users/{id}

Update user profile.

- Access Bearer
- Request path `{id}` · `application/json` [UserUpdateRequest](#userupdaterequest)
- Response `200 JSON {success: true, data: userService.updateProfile(…)}`.
- Service [userService.js 147](../src/services/userService.js#L147)
- Source [userController.js 58](../src/controllers/userController.js#L58) · [userRoutes.js 48](../src/routes/userRoutes.js#L48)

### GET /api/users/{id}/orders

List user orders.

- Access Bearer
- Request path `{id}` · query `page` (integer, default 1), `limit` (integer, default 10), `status` (string)
- Response `200 JSON {success: true, data: result.data, pagination}`.
- Service [userService.js 248](../src/services/userService.js#L248)
- Source [userController.js 83](../src/controllers/userController.js#L83) · [userRoutes.js 49](../src/routes/userRoutes.js#L49)

### GET /api/users/{id}/orders/{orderId}/payments

Get payment attempts for a user order.

- Access Bearer
- Request path `{id}`, `{orderId}` · query `page` (integer, default 1), `limit` (integer, default 10)
- Response `200 JSON {success: true, data: result.data, pagination}`.
- Service [userService.js 352](../src/services/userService.js#L352)
- Source [userController.js 228](../src/controllers/userController.js#L228) · [userRoutes.js 50](../src/routes/userRoutes.js#L50)

### GET /api/users/{id}/payments

Get user payment attempts.

- Access Bearer
- Request path `{id}` · query `page` (integer, default 1), `limit` (integer, default 10), `status` (string), `order` (string)
- Response `200 JSON {success: true, data: result.data, pagination}`.
- Service [userService.js 330](../src/services/userService.js#L330)
- Source [userController.js 204](../src/controllers/userController.js#L204) · [userRoutes.js 51](../src/routes/userRoutes.js#L51)

### GET /api/users/{id}/payments/{paymentId}

Get user payment detail including active QR metadata.

- Access Bearer
- Request path `{id}`, `{paymentId}`
- Response `200 JSON {success: true, data: userService.getPayment(…)}`.
- Service [userService.js 341](../src/services/userService.js#L341)
- Source [userController.js 216](../src/controllers/userController.js#L216) · [userRoutes.js 52](../src/routes/userRoutes.js#L52)

### GET /api/users/{id}/invoices

Get user invoices.

- Access Bearer
- Request path `{id}` · query `page` (integer, default 1), `limit` (integer, default 10), `status` (string)
- Response `200 JSON {success: true, data: result.data, pagination}`.
- Service [userService.js 272](../src/services/userService.js#L272)
- Source [userController.js 143](../src/controllers/userController.js#L143) · [userRoutes.js 53](../src/routes/userRoutes.js#L53)

### GET /api/users/{id}/invoices/{invoiceId}/download

Download user invoice.

- Access Bearer
- Request path `{id}`, `{invoiceId}`
- Response `200 file attachment`.
- Service [userService.js 293](../src/services/userService.js#L293)
- Source [userController.js 167](../src/controllers/userController.js#L167) · [userRoutes.js 54](../src/routes/userRoutes.js#L54)

### GET /api/users/{id}/invoices/{invoiceId}

Get user invoice.

- Access Bearer
- Request path `{id}`, `{invoiceId}`
- Response `200 JSON {success: true, data: userService.getInvoice(…)}`.
- Service [userService.js 282](../src/services/userService.js#L282)
- Source [userController.js 155](../src/controllers/userController.js#L155) · [userRoutes.js 55](../src/routes/userRoutes.js#L55)

### GET /api/users/{id}/shipments

Get user shipments.

- Access Bearer
- Request path `{id}` · query `page` (integer, default 1), `limit` (integer, default 10), `status` (string)
- Response `200 JSON {success: true, data: result.data, pagination}`.
- Service [userService.js 361](../src/services/userService.js#L361)
- Source [userController.js 240](../src/controllers/userController.js#L240) · [userRoutes.js 56](../src/routes/userRoutes.js#L56)

### GET /api/users/{id}/shipments/{shipmentId}

Get user shipment detail.

- Access Bearer
- Request path `{id}`, `{shipmentId}`
- Response `200 JSON {success: true, data: userService.getShipment(…)}`.
- Service [userService.js 371](../src/services/userService.js#L371)
- Source [userController.js 252](../src/controllers/userController.js#L252) · [userRoutes.js 57](../src/routes/userRoutes.js#L57)

### GET /api/users/{id}/notifications

Get user notifications.

- Access Bearer
- Request path `{id}` · query `page` (integer, default 1), `limit` (integer, default 10), `status` (string), `unread` (string)
- Response `200 JSON {success: true, data: result.data, pagination}`.
- Service [userService.js 308](../src/services/userService.js#L308)
- Source [userController.js 181](../src/controllers/userController.js#L181) · [userRoutes.js 58](../src/routes/userRoutes.js#L58)

### PATCH /api/users/{id}/notifications/read-all

Mark all user notifications as read.

- Access Bearer
- Request path `{id}`
- Response `200 JSON {success: true, data: userService.markAllNotificationsRead(…)}`.
- Service [userService.js 393](../src/services/userService.js#L393)
- Source [userController.js 276](../src/controllers/userController.js#L276) · [userRoutes.js 59](../src/routes/userRoutes.js#L59)

### PATCH /api/users/{id}/notifications/{notificationId}/read

Mark user notification as read.

- Access Bearer
- Request path `{id}`, `{notificationId}`
- Response `200 JSON {success: true, data: userService.markNotificationRead(…)}`.
- Service [userService.js 319](../src/services/userService.js#L319)
- Source [userController.js 193](../src/controllers/userController.js#L193) · [userRoutes.js 60](../src/routes/userRoutes.js#L60)

### GET /api/users/{id}/notifications/{notificationId}

Get user notification detail.

- Access Bearer
- Request path `{id}`, `{notificationId}`
- Response `200 JSON {success: true, data: userService.getNotification(…)}`.
- Service [userService.js 382](../src/services/userService.js#L382)
- Source [userController.js 264](../src/controllers/userController.js#L264) · [userRoutes.js 61](../src/routes/userRoutes.js#L61)

### DELETE /api/users/{id}/notifications/{notificationId}

Archive user notification.

- Access Bearer
- Request path `{id}`, `{notificationId}`
- Response `200 JSON {success: true, data: userService.archiveNotification(…)}`.
- Service [userService.js 399](../src/services/userService.js#L399)
- Source [userController.js 288](../src/controllers/userController.js#L288) · [userRoutes.js 62](../src/routes/userRoutes.js#L62)

### GET /api/users/{id}/wishlist

Get user wishlist.

- Access Bearer for the account owner. Other accounts receive `403`.
- Request path `{id}` plus `page`, `limit` (default and maximum 100), `q` or `search` (title substring), `sort` (`newest`, `oldest`, `title`, `-title`), and `format` (`paperback`, `hardcover`, `ebook`, `audiobook`, `digital`).
- Response `200 JSON {success: true, data: userService.getWishlist(…)}`.
- Service [userService.js 258](../src/services/userService.js#L258)
- Source [userController.js 95](../src/controllers/userController.js#L95) · [userRoutes.js 63](../src/routes/userRoutes.js#L63)

### GET /api/users/{id}/library

Get user library.

- Access Bearer for the account owner. Other accounts receive `403`.
- Request path `{id}` plus `page`, `limit` (default and maximum 100), `q` or `search` (title substring), `sort` (`newest`, `oldest`, `title`, `-title`), and `format` (`paperback`, `hardcover`, `ebook`, `audiobook`, `digital`).
- Response `200 JSON {success: true, data: userService.getLibrary(…)}`.
- Service [userService.js 265](../src/services/userService.js#L265)
- Source [userController.js 107](../src/controllers/userController.js#L107) · [userRoutes.js 64](../src/routes/userRoutes.js#L64)

### POST /api/users/{id}/wishlist

Add book to wishlist.

- Access Bearer
- Request path `{id}` · `application/json` [WishlistRequest](#wishlistrequest) (required by spec)
- Response `200 JSON {success: true, data: userService.addToWishlist(…)}`.
- Service [userService.js 409](../src/services/userService.js#L409)
- Source [userController.js 119](../src/controllers/userController.js#L119) · [userRoutes.js 65](../src/routes/userRoutes.js#L65)

### DELETE /api/users/{id}/wishlist/{bookId}

Remove book from wishlist.

- Access Bearer
- Request path `{id}`, `{bookId}`
- Response `200 JSON {success: true, data: userService.removeFromWishlist(…)}`.
- Service [userService.js 420](../src/services/userService.js#L420)
- Source [userController.js 131](../src/controllers/userController.js#L131) · [userRoutes.js 66](../src/routes/userRoutes.js#L66)


## Author Access

### GET /api/authors/me/dashboard-access

Get current author dashboard access status.

- Access author / admin
- Request No request body or parameters declared.
- Response `200 JSON {success: true, data: authorAccessService.getAuthorDashboardStatus(…)}`.
- Contract note Returns historical dashboard entitlement/purchase state and features.paidAuthorDashboardAccess. When the feature is false, approved authors can access dashboard without paid entitlement.
- Service [authorAccessService.js 81](../src/services/authorAccessService.js#L81)
- Source [authorAccessController.js 9](../src/controllers/authorAccessController.js#L9) · [authorRoutes.js 49](../src/routes/authorRoutes.js#L49)

### POST /api/authors/me/dashboard-access/purchase

Initiate author dashboard plan purchase.

- Access author / admin
- Request No body. Backend selects the active plan and its price.
- Response `201 JSON {success: true, data: authorAccessService.createDashboardAccessPurchase(…)}`.
- Contract note When AUTHOR_DASHBOARD_PAID_ACCESS_ENABLED=false, returns 409 AUTHOR_DASHBOARD_PAID_ACCESS_DISABLED and creates no purchase/payment.
- Service [authorAccessService.js 182](../src/services/authorAccessService.js#L182)
- Source [authorAccessController.js 21](../src/controllers/authorAccessController.js#L21) · [authorRoutes.js 50](../src/routes/authorRoutes.js#L50)

### PUT /api/authors/me/dashboard-access/purchases/{purchaseId}/verify-payment

Submit UTR for author access purchase.

- Access author / admin
- Request path `{purchaseId}` · `application/json` [PaymentVerificationRequest](#paymentverificationrequest) (required by spec)
- Response `200 JSON {success: true, data: authorAccessService.submitPurchaseUTR(…)}`. Direct errors `400`.
- Service [authorAccessService.js 273](../src/services/authorAccessService.js#L273)
- Source [authorAccessController.js 33](../src/controllers/authorAccessController.js#L33) · [authorRoutes.js 51](../src/routes/authorRoutes.js#L51)


## Authors

### GET /api/authors/me/payment-details

Get masked payout details for current author.

- Access author / admin
- Request No request body or parameters declared.
- Response `200 JSON {success: true, data: userService.getAuthorPaymentDetails(…)}`.
- Contract note Never returns the full bank account number.
- Service [userService.js 236](../src/services/userService.js#L236)
- Source [authorProfileController.js 34](../src/controllers/authorProfileController.js#L34) · [authorRoutes.js 52](../src/routes/authorRoutes.js#L52)

### GET /api/authors

List authors.

- Access Public
- Request query `page` (integer, default 1), `limit` (integer, default 10)
- Response `200 JSON {success: true, data: result.data, pagination}`. Direct errors `500`.
- Service [authorService.js 25](../src/services/authorService.js#L25)
- Source [authorController.js 6](../src/controllers/authorController.js#L6) · [authorRoutes.js 70](../src/routes/authorRoutes.js#L70)

### PUT /api/authors/{id}

Update author profile.

- Access author / admin
- Request path `{id}` · `application/json` [AuthorProfileUpdateRequest](#authorprofileupdaterequest)
- Response `200 JSON {success: true, message, data: userService.updateAuthorProfile(…)}`.
- Contract note Author can update own name, bio, and profile image. Email is intentionally locked.
- Service [userService.js 165](../src/services/userService.js#L165)
- Source [authorProfileController.js 8](../src/controllers/authorProfileController.js#L8) · [authorRoutes.js 71](../src/routes/authorRoutes.js#L71)

### PUT /api/authors/{id}/payment-details

Update author payout details.

- Access author / admin
- Request path `{id}` · `application/json` [AuthorPaymentDetailsRequest](#authorpaymentdetailsrequest) (required by spec)
- Response `200 JSON {success: true, message, data: userService.updateAuthorPaymentDetails(…)}`.
- Contract note Stores UPI or bank payout details securely and returns only masked account information.
- Service [userService.js 199](../src/services/userService.js#L199)
- Source [authorProfileController.js 21](../src/controllers/authorProfileController.js#L21) · [authorRoutes.js 72](../src/routes/authorRoutes.js#L72)

### GET /api/authors/{id}

Get author.

- Access Public
- Request path `{id}`
- Response `200 JSON {success: true, data: authorService.getAuthorById(…)}`.
- Service [authorService.js 36](../src/services/authorService.js#L36)
- Source [authorController.js 18](../src/controllers/authorController.js#L18) · [authorRoutes.js 73](../src/routes/authorRoutes.js#L73)

### GET /api/authors/{id}/books

Get author books.

- Access Public
- Request path `{id}` · query `page` (integer, default 1), `limit` (integer, default 10), `sort` (string)
- Response `200 JSON {success: true, data: result.data, pagination}`. Direct errors `500`.
- Service [authorService.js 51](../src/services/authorService.js#L51)
- Source [authorController.js 30](../src/controllers/authorController.js#L30) · [authorRoutes.js 74](../src/routes/authorRoutes.js#L74)

### GET /api/authors/{id}/stats

Get author stats.

- Access Bearer
- Request path `{id}`
- Response `200 JSON {success: true, data: authorService.getAuthorStats(…)}`.
- Service [authorService.js 60](../src/services/authorService.js#L60)
- Source [authorController.js 44](../src/controllers/authorController.js#L44) · [authorRoutes.js 86](../src/routes/authorRoutes.js#L86)

### GET /api/authors/{id}/analytics

Get author analytics alias.

- Access Bearer
- Request path `{id}`
- Response `200 JSON {success: true, data: authorService.getAuthorStats(…)}`.
- Service [authorService.js 60](../src/services/authorService.js#L60)
- Source [authorController.js 44](../src/controllers/authorController.js#L44) · [authorRoutes.js 87](../src/routes/authorRoutes.js#L87)


## Author Dashboard

### GET /api/authors/me/books/performance

Get authenticated author book performance breakdown.

- Access Bearer
- Request No request body or parameters declared.
- Response `200 JSON {success: true, data: authorDashboardService.getAuthorBookPerformance(…)}`.
- Contract note Uses canonical author dashboard authorization gate.
- Service [authorDashboardService.js 228](../src/services/authorDashboardService.js#L228)
- Source [authorController.js 92](../src/controllers/authorController.js#L92) · [authorRoutes.js 55](../src/routes/authorRoutes.js#L55)

### GET /api/authors/me/dashboard

Get authenticated author dashboard metrics summary.

- Access Bearer
- Request No request body or parameters declared.
- Response `200 JSON {success: true, data: authorDashboardService.getDashboardSummary(…)}`.
- Contract note Requires author role plus active entitlement when paid feature is enabled; author role alone when disabled. Admin always allowed.
- Service [authorDashboardService.js 25](../src/services/authorDashboardService.js#L25)
- Source [authorController.js 68](../src/controllers/authorController.js#L68) · [authorRoutes.js 77](../src/routes/authorRoutes.js#L77)

### GET /api/authors/me/analytics

Get authenticated author sales time-series analytics.

- Access Bearer
- Request query `range` (string), `from` (string (date-time)), `to` (string (date-time))
- Response `200 JSON {success: true, data: authorDashboardService.getAuthorAnalytics(…)}`.
- Contract note Uses canonical author dashboard authorization gate.
- Service [authorDashboardService.js 153](../src/services/authorDashboardService.js#L153)
- Source [authorController.js 80](../src/controllers/authorController.js#L80) · [authorRoutes.js 78](../src/routes/authorRoutes.js#L78)

### GET /api/authors/me/royalties

Get authenticated author paginated royalty history.

- Access Bearer
- Request query `page` (integer, default 1), `limit` (integer, default 10), `bookId` (string), `from` (string (date-time)), `to` (string (date-time))
- Response `200 JSON {success: true, data: authorDashboardService.getAuthorRoyaltyHistory(…)}`.
- Contract note Uses canonical author dashboard authorization gate.
- Service [authorDashboardService.js 234](../src/services/authorDashboardService.js#L234)
- Source [authorController.js 104](../src/controllers/authorController.js#L104) · [authorRoutes.js 79](../src/routes/authorRoutes.js#L79)

### GET /api/authors/{id}/royalties/history

Get royalty history for an authorized author.

- Access Bearer
- Request path `{id}` · query passed to the controller service
- Response `200 JSON {success: true, data: authorService.getRoyaltiesHistory(…)}`.
- Service [authorService.js 73](../src/services/authorService.js#L73)
- Source [authorController.js 56](../src/controllers/authorController.js#L56) · [authorRoutes.js 88](../src/routes/authorRoutes.js#L88)


## Author Publishing

### GET /api/authors/me/books

List author owned book drafts.

- Access author / admin
- Request query `page` (integer, default 1), `limit` (integer, default 10), `status` (string), `search` (string), `sort` (string)
- Response `200 JSON {success: true, data: result.books, pagination}`.
- Service [authorBookService.js 117](../src/services/authorBookService.js#L117)
- Source [authorBookController.js 6](../src/controllers/authorBookController.js#L6) · [authorRoutes.js 58](../src/routes/authorRoutes.js#L58)

### POST /api/authors/me/books

Create author book draft.

- Access author / admin
- Request `application/json` [AuthorBookCreateRequest](#authorbookcreaterequest) (required by spec)
- Response `201 JSON {success: true, data: {book}}`.
- Contract note Author-owned draft payload only. Book.mrp is canonical; legacy price is accepted only as a synchronized compatibility alias.
- Service [authorBookService.js 155](../src/services/authorBookService.js#L155)
- Source [authorBookController.js 37](../src/controllers/authorBookController.js#L37) · [authorRoutes.js 59](../src/routes/authorRoutes.js#L59)

### GET /api/authors/me/books/{bookId}

Get author owned book detail.

- Access author / admin
- Request path `{bookId}`
- Response `200 JSON {success: true, data: authorBookService.getAuthorBookDetail(…)}`.
- Service [authorBookService.js 140](../src/services/authorBookService.js#L140)
- Source [authorBookController.js 22](../src/controllers/authorBookController.js#L22) · [authorRoutes.js 60](../src/routes/authorRoutes.js#L60)

### PUT /api/authors/me/books/{bookId}

Update author book draft.

- Access author / admin
- Request path `{bookId}` · `application/json` [AuthorBookUpdateRequest](#authorbookupdaterequest)
- Response `200 JSON {success: true, data: {book}}`.
- Contract note Author may update only allowlisted draft fields. Admin-only fields are rejected.
- Service [authorBookService.js 214](../src/services/authorBookService.js#L214)
- Source [authorBookController.js 54](../src/controllers/authorBookController.js#L54) · [authorRoutes.js 61](../src/routes/authorRoutes.js#L61)

### DELETE /api/authors/me/books/{bookId}

Delete author book draft.

- Access author / admin
- Request path `{bookId}`
- Response `200 JSON {success: true, data: authorBookService.deleteAuthorBookDraft(…)}`.
- Service [authorBookService.js 249](../src/services/authorBookService.js#L249)
- Source [authorBookController.js 71](../src/controllers/authorBookController.js#L71) · [authorRoutes.js 62](../src/routes/authorRoutes.js#L62)

### POST /api/authors/me/books/{bookId}/submit

Submit author book for editorial review.

- Access author / admin
- Request path `{bookId}` · `application/json` [BookSubmissionRequest](#booksubmissionrequest) (required by spec)
- Response `201 JSON {success: true, data: {book, publishRequest}}`.
- Contract note packageId is required and must reference an active publishing package.
- Service [authorBookService.js 275](../src/services/authorBookService.js#L275)
- Source [authorBookController.js 86](../src/controllers/authorBookController.js#L86) · [authorRoutes.js 63](../src/routes/authorRoutes.js#L63)

### POST /api/authors/me/uploads/document

Upload author manuscript document.

- Access author / admin
- Request `multipart/form-data` [MultipartDocumentRequest](#multipartdocumentrequest) (required by spec)
- Response `200 JSON {success: true, data: {url}}`. Direct errors `400`, `500`.
- Contract note Multipart field: document. Allowed: pdf, doc, docx. Default max size: 25MB. Requires Cloudinary configuration.
- Source [uploadController.js 35](../src/controllers/uploadController.js#L35) · [authorRoutes.js 66](../src/routes/authorRoutes.js#L66)

### POST /api/authors/me/uploads/image

Upload author book cover image.

- Access author / admin
- Request `multipart/form-data` [MultipartImageRequest](#multipartimagerequest) (required by spec)
- Response `200 JSON {success: true, data: {url}}`. Direct errors `400`, `500`.
- Contract note Multipart field: image. Allowed: jpg, jpeg, png, webp, gif. Default max size: 25MB. Requires Cloudinary configuration.
- Source [uploadController.js 6](../src/controllers/uploadController.js#L6) · [authorRoutes.js 67](../src/routes/authorRoutes.js#L67)


## Publishing

### GET /api/publishing-terms

Get current publishing terms version.

- Access Public
- Request No request body or parameters declared.
- Response `200 JSON {success: true, data: {currentVersion, effectiveAt, enforcementEnabled}}`.
- Service [publishingTermsService.js 42](../src/services/publishingTermsService.js#L42)
- Source [publishingTermsController.js 9](../src/controllers/publishingTermsController.js#L9) · [publishRoutes.js 15](../src/routes/publishRoutes.js#L15)

### GET /api/authors/me/publishing-terms

Get current author publishing terms acceptance status.

- Access author / admin
- Request No request body or parameters declared.
- Response `200 JSON {success: true, data: {currentVersion, effectiveAt, enforcementEnabled, accepted, requiresAcceptance, acceptedVersion, acceptedAt}}`.
- Service [publishingTermsService.js 51](../src/services/publishingTermsService.js#L51)
- Source [publishingTermsController.js 17](../src/controllers/publishingTermsController.js#L17) · [publishRoutes.js 16](../src/routes/publishRoutes.js#L16)

### POST /api/authors/me/publishing-terms/accept

Accept current publishing terms.

- Access author / admin
- Request `application/json` [PublishingTermsAcceptanceRequest](#publishingtermsacceptancerequest) (required by spec)
- Response `201 JSON {success: true, data: publishingTermsService.accept(…)}`.
- Service [publishingTermsService.js 71](../src/services/publishingTermsService.js#L71)
- Source [publishingTermsController.js 26](../src/controllers/publishingTermsController.js#L26) · [publishRoutes.js 17](../src/routes/publishRoutes.js#L17)

### POST /api/publish-requests

Create publish request.

- Access author / admin
- Request `application/json` [PublishRequestCreate](#publishrequestcreate) (required by spec)
- Response `201 JSON {success: true, data: {publishRequest}}`.
- Service [publishingService.js 24](../src/services/publishingService.js#L24)
- Source [publishController.js 6](../src/controllers/publishController.js#L6) · [publishRoutes.js 18](../src/routes/publishRoutes.js#L18)

### GET /api/publish-packages

List publish packages.

- Access Public
- Request No request body or parameters declared.
- Response `200 JSON {success: true, data: publishingService.listActivePackages(…)}`. Direct errors `500`.
- Service [publishingService.js 48](../src/services/publishingService.js#L48)
- Source [publishController.js 28](../src/controllers/publishController.js#L28) · [publishRoutes.js 19](../src/routes/publishRoutes.js#L19)

## Request payload catalog

Nested required fields apply when their parent is supplied. Service validation can add conditions and aliases.

### AdminBookCreateRequest

Media type `application/json`.

- `title` · string, required
- `description` · string, required
- `author` · string, optional in schema. Optional author ObjectId. Defaults to current admin user when omitted.
- `category` · string, required. Category ObjectId.
- `mrp` · number, required. Canonical book price. Preferred field for new frontend code.
- `price` · number, optional in schema. Legacy compatibility alias for mrp. If supplied with mrp, both values must match.
- `royaltyPercentage` · number, optional in schema
- `printingCost` · number, optional in schema
- `platformCharges` · number, optional in schema
- `deliveryCharges` · number, optional in schema
- `coverImage` · string (uri), optional in schema
- `stock` · integer, optional in schema
- `reservedStock` · integer, optional in schema
- `status` · draft / published / archived, optional in schema
- `discountPrice` · number, optional in schema
- `isBestseller` · boolean, optional in schema
- `isFeatured` · boolean, optional in schema
- `isNewRelease` · boolean, optional in schema
- `isbn` · string, optional in schema
- `pages` · integer, optional in schema
- `format` · hardcover / paperback / ebook / audiobook, optional in schema

Example request

~~~json
{
  "title": "Enterprise Publishing Systems",
  "description": "A practical book about modern publishing operations.",
  "category": "66b4f5a2a44d2c0012a9c102",
  "author": "66b4f5a2a44d2c0012a9c103",
  "mrp": 499,
  "royaltyPercentage": 10,
  "coverImage": "https://example.com/cover.jpg",
  "stock": 100,
  "status": "published",
  "discountPrice": 399,
  "isFeatured": true,
  "isbn": "9781234567890",
  "pages": 320,
  "format": "paperback"
}
~~~

### AdminBookUpdateRequest

Media type `application/json`.

- `title` · string, optional in schema
- `description` · string, optional in schema
- `author` · string, optional in schema
- `category` · string, optional in schema
- `mrp` · number, optional in schema. Canonical book price. Preferred field for new frontend code.
- `price` · number, optional in schema. Legacy compatibility alias for mrp. If supplied with mrp, both values must match.
- `royaltyPercentage` · number, optional in schema
- `printingCost` · number, optional in schema
- `platformCharges` · number, optional in schema
- `deliveryCharges` · number, optional in schema
- `coverImage` · string (uri), optional in schema
- `stock` · integer, optional in schema
- `reservedStock` · integer, optional in schema
- `status` · draft / published / archived, optional in schema
- `discountPrice` · number, optional in schema
- `isBestseller` · boolean, optional in schema
- `isFeatured` · boolean, optional in schema
- `isNewRelease` · boolean, optional in schema
- `isbn` · string, optional in schema
- `pages` · integer, optional in schema
- `format` · hardcover / paperback / ebook / audiobook, optional in schema

Example request

~~~json
{
  "mrp": 449,
  "royaltyPercentage": 12,
  "stock": 120,
  "status": "published",
  "isBestseller": true
}
~~~

### AdminUserCreateRequest

Media type `application/json`.

- `name` · string, required
- `email` · string (email), required
- `password` · string, optional in schema. Required except when role=author. Omit for a seven-day set-password invitation.
- `role` · user / visitor / reader / author / admin, optional in schema. Admin-only role assignment. user is normalized to reader.
- `isActive` · boolean, optional in schema
- `status` · Active / Suspended, optional in schema. Frontend compatibility alias for isActive.

Example request

~~~json
{
  "name": "Created By Admin",
  "email": "created-by-admin@example.com",
  "password": "StrongPass123!",
  "role": "reader",
  "isActive": true
}
~~~

### AdminUserUpdateRequest

Media type `application/json`.

- `role` · user / visitor / reader / author / admin, optional in schema. user is normalized to reader.
- `isActive` · boolean, optional in schema
- `status` · Active / Suspended, optional in schema. Frontend compatibility alias for isActive.

Example request

~~~json
{
  "type": "object",
  "properties": {
    "role": {
      "type": "string",
      "enum": [
        "user",
        "visitor",
        "reader",
        "author",
        "admin"
      ],
      "description": "user is normalized to reader."
    },
    "isActive": {
      "type": "boolean"
    },
    "status": {
      "type": "string",
      "enum": [
        "Active",
        "Suspended"
      ],
      "description": "Frontend compatibility alias for isActive."
    }
  }
}
~~~

### AuthorAccessGrantRequest

Media type `application/json`.

- `userId` · string, required. Author user ObjectId to grant dashboard entitlement.
- `reason` · string, optional in schema. Optional audit reason.

Example request

~~~json
{
  "userId": "66b4f5a2a44d2c0012a9c105",
  "reason": "Manual access approved by operations."
}
~~~

### AuthorAccessPlanRequest

Media type `application/json`.

- `name` · string, optional in schema
- `description` · string, optional in schema
- `amount` · number, required
- `currency` · string, optional in schema
- `status` · DRAFT / ACTIVE / ARCHIVED, optional in schema
- `version` · integer, optional in schema

Example request

~~~json
{
  "name": "Author Dashboard Access",
  "description": "One-time author dashboard operational access plan",
  "amount": 4999,
  "currency": "INR",
  "status": "ACTIVE"
}
~~~

### AuthorAccessReasonRequest

Media type `application/json`.

- `reason` · string, optional in schema. Optional audit reason. userId comes from the URL path.

Example request

~~~json
{
  "reason": "Administrative entitlement update."
}
~~~

### AuthorApplicationRequest

Media type `application/json`.

- `penName` · string, optional in schema
- `fullName` · string, optional in schema. Optional contact name; defaults to the authenticated account name.
- `email` · string (email), optional in schema. Optional contact email; defaults to the authenticated account email.
- `phone` · string, optional in schema
- `bio` · string, optional in schema
- `portfolioUrl` · string (uri), optional in schema
- `experience` · string, optional in schema

Example request

~~~json
{
  "type": "object",
  "properties": {
    "penName": {
      "type": "string"
    },
    "fullName": {
      "type": "string",
      "description": "Optional contact name; defaults to the authenticated account name."
    },
    "email": {
      "type": "string",
      "format": "email",
      "description": "Optional contact email; defaults to the authenticated account email."
    },
    "phone": {
      "type": "string"
    },
    "bio": {
      "type": "string"
    },
    "portfolioUrl": {
      "type": "string",
      "format": "uri"
    },
    "experience": {
      "type": "string"
    }
  }
}
~~~

### AuthorApplicationStatusRequest

Media type `application/json`.

- `status` · approved / rejected, required

Example request

~~~json
{
  "type": "object",
  "required": [
    "status"
  ],
  "properties": {
    "status": {
      "type": "string",
      "enum": [
        "approved",
        "rejected"
      ]
    }
  }
}
~~~

### AuthorBookCreateRequest

Media type `application/json`.

- `title` · string, required
- `description` · string, required
- `category` · string, required. Category ObjectId.
- `mrp` · number, optional in schema. Canonical book price. Preferred field for new frontend code.
- `price` · number, optional in schema. Legacy compatibility alias for mrp. If supplied with mrp, both values must match.
- `format` · hardcover / paperback / ebook / audiobook, optional in schema
- `coverImage` · string (uri), optional in schema
- `isbn` · string, optional in schema
- `pages` · integer, optional in schema

Example request

~~~json
{
  "title": "My Publishing Journey",
  "description": "A draft manuscript prepared by the authenticated author.",
  "category": "66b4f5a2a44d2c0012a9c102",
  "mrp": 399,
  "coverImage": "https://example.com/cover.jpg",
  "pages": 240,
  "format": "paperback"
}
~~~

### AuthorBookUpdateRequest

Media type `application/json`.

- `title` · string, optional in schema
- `description` · string, optional in schema
- `category` · string, optional in schema. Category ObjectId.
- `mrp` · number, optional in schema. Canonical book price. Preferred field for new frontend code.
- `price` · number, optional in schema. Legacy compatibility alias for mrp. If supplied with mrp, both values must match.
- `format` · hardcover / paperback / ebook / audiobook, optional in schema
- `coverImage` · string (uri), optional in schema
- `isbn` · string, optional in schema
- `pages` · integer, optional in schema

Example request

~~~json
{
  "title": "My Updated Publishing Journey",
  "mrp": 449,
  "pages": 260
}
~~~

### AuthorPaymentDetailsRequest

Media type `application/json`.

- `paymentDetails` · object, optional in schema. Partial update. Omitted fields preserve existing values; empty strings clear individual fields. The response never includes the raw account number.
- `paymentDetails.accountHolderName` · string, optional in schema
- `paymentDetails.bankName` · string, optional in schema
- `paymentDetails.accountNumber` · string, optional in schema
- `paymentDetails.ifscCode` · string, optional in schema
- `paymentDetails.upiId` · string, optional in schema
- `payoutDetails` · object, optional in schema. Compatibility alias for paymentDetails.

### AuthorProfileUpdateRequest

Media type `application/json`.

- `name` · string, optional in schema
- `bio` · string, optional in schema
- `profilePicture` · string or null, optional in schema. Send null or an empty string to clear.
- `profileImage` · string or null, optional in schema. Compatibility alias for profilePicture; send null or an empty string to clear.

### BookSubmissionRequest

Media type `application/json`.

- `fileUrl` · string (uri), required. Uploaded manuscript URL. documentUrl or manuscriptUrl are accepted compatibility aliases.
- `documentUrl` · string (uri), optional in schema. Compatibility alias for fileUrl.
- `manuscriptUrl` · string (uri), optional in schema. Compatibility alias for fileUrl.
- `packageId` · string, required. Required active PublishPackage ObjectId.
- `genre` · string, optional in schema. Optional. Defaults from category name or General.
- `wordCount` · integer, optional in schema. Optional. Defaults from pages * 300 or 25000.
- `pages` · integer, optional in schema. Optional helper for deriving wordCount when wordCount is omitted.

Example request

~~~json
{
  "fileUrl": "https://res.cloudinary.com/demo/raw/upload/manuscript.pdf",
  "packageId": "66b4f5a2a44d2c0012a9c104",
  "genre": "Business",
  "wordCount": 52000
}
~~~

### CategoryCreateRequest

Media type `application/json`.

- `name` · string, required
- `slug` · string, optional in schema. Optional. Generated from name when omitted.
- `description` · string, optional in schema
- `shortDescription` · string, optional in schema
- `image` · string (uri), optional in schema
- `banner` · string (uri), optional in schema
- `icon` · string, optional in schema
- `seoTitle` · string, optional in schema
- `seoDescription` · string, optional in schema
- `parentCategory` · string, optional in schema
- `sortOrder` · number, optional in schema
- `featured` · boolean, optional in schema
- `active` · boolean, optional in schema
- `metadata` · object, optional in schema

Example request

~~~json
{
  "name": "Business Books",
  "description": "Books for founders, operators, and enterprise teams.",
  "shortDescription": "Business and operations titles.",
  "featured": true,
  "sortOrder": 10,
  "seoTitle": "Business Books",
  "seoDescription": "Business books from Harglim Publishers."
}
~~~

### CategoryStatusRequest

Media type `application/json`.

- `active` · boolean, required

Example request

~~~json
{
  "active": false
}
~~~

### CategoryUpdateRequest

Media type `application/json`.

- `name` · string, optional in schema
- `slug` · string, optional in schema
- `description` · string, optional in schema
- `shortDescription` · string, optional in schema
- `image` · string (uri), optional in schema
- `banner` · string (uri), optional in schema
- `icon` · string, optional in schema
- `seoTitle` · string, optional in schema
- `seoDescription` · string, optional in schema
- `parentCategory` · string, optional in schema
- `sortOrder` · number, optional in schema
- `featured` · boolean, optional in schema
- `active` · boolean, optional in schema
- `metadata` · object, optional in schema

Example request

~~~json
{
  "description": "Updated category description.",
  "featured": false,
  "sortOrder": 20
}
~~~

### ChangePasswordRequest

Media type `application/json`.

- `currentPassword` · string, required
- `password` · string, required

Example request

~~~json
{
  "type": "object",
  "required": [
    "currentPassword",
    "password"
  ],
  "properties": {
    "currentPassword": {
      "type": "string",
      "minLength": 6
    },
    "password": {
      "type": "string",
      "minLength": 6
    }
  }
}
~~~

### ContactRequest

Media type `application/json`.

- `name` · string, required
- `email` · string (email), required
- `phone` · string, optional in schema
- `mobile` · string, optional in schema. Compatibility alias for phone.
- `subject` · string, optional in schema
- `message` · string, required
- `source` · string, optional in schema
- `page` · string, optional in schema. Optional frontend page/context metadata.

### ContentUpdateRequest

Media type `application/json`.

- `hero` · object, optional in schema
- `about` · object, optional in schema
- `contact` · object, optional in schema
- `faq` · array of object, optional in schema
- `footer` · object, optional in schema
- `socialLinks` · object, optional in schema
- `seo` · object, optional in schema
- `announcements` · array of object, optional in schema
- `siteSettings` · object, optional in schema
- `homeTitle` · string, optional in schema
- `homeSubtitle` · string, optional in schema
- `publishTitle` · string, optional in schema
- `publishSubtitle` · string, optional in schema
- `packagesJson` · string, optional in schema
- `authorGuidelinesText` · string, optional in schema
- `royaltySummary` · string, optional in schema
- `announcementActive` · boolean, optional in schema
- `announcementText` · string, optional in schema
- `adminProfileImage` · string (uri), optional in schema. Admin-only. Excluded from public GET /api/content.
- `homeHeroCtaText` · string, optional in schema
- `homeFeaturedTitle` · string, optional in schema
- `homeBestsellerTitle` · string, optional in schema
- `homeCtaHeading` · string, optional in schema
- `homeCtaSubtitle` · string, optional in schema
- `homeCtaButtonText` · string, optional in schema
- `contactSupportEmail` · string, optional in schema
- `contactAddressLine1` · string, optional in schema
- `contactAddressLine2` · string, optional in schema
- `careersEmail` · string, optional in schema
- `socialFacebook` · string, optional in schema
- `socialTwitter` · string, optional in schema
- `socialInstagram` · string, optional in schema
- `socialLinkedin` · string, optional in schema
- `homeWhyChooseJson` · string, optional in schema
- `aboutValuesJson` · string, optional in schema
- `aboutTeamJson` · string, optional in schema
- `publishServicesJson` · string, optional in schema
- `publishStepsJson` · string, optional in schema
- `guidelinesSectionsJson` · string, optional in schema
- `guidelinesStepsJson` · string, optional in schema
- `royaltyScheduleJson` · string, optional in schema
- `royaltyExamplesJson` · string, optional in schema
- `royaltyFaqsJson` · string, optional in schema
- `returnsStepsJson` · string, optional in schema
- `returnsEligibleJson` · string, optional in schema
- `returnsNotEligibleJson` · string, optional in schema
- `returnsFaqsJson` · string, optional in schema
- `privacySectionsJson` · string, optional in schema
- `termsSectionsJson` · string, optional in schema
- `careersBenefitsJson` · string, optional in schema
- `aboutTitle` · string, optional in schema. Compatibility alias for about.title.
- `aboutSubtitle` · string, optional in schema. Compatibility alias for about.subtitle.
- `aboutStory` · string, optional in schema. Compatibility alias for about.body.
- `aboutMission` · string, optional in schema. Compatibility alias for about.mission.
- `aboutVision` · string, optional in schema. Compatibility alias for about.vision.
- `contactEmail` · string, optional in schema. Compatibility alias for contact.email.
- `contactPhone` · string, optional in schema. Compatibility alias for contact.phone.
- `contactAddress` · string, optional in schema. Compatibility alias for contact.address.
- `contactHours` · string, optional in schema. Compatibility alias for contact.hours.
- `faqsJson` · string, optional in schema. JSON-string compatibility alias for faq.

Example request

~~~json
{
  "type": "object",
  "properties": {
    "hero": {
      "type": "object",
      "additionalProperties": true
    },
    "about": {
      "type": "object",
      "additionalProperties": true
    },
    "contact": {
      "type": "object",
      "additionalProperties": true
    },
    "faq": {
      "type": "array",
      "items": {
        "type": "object",
        "additionalProperties": true
      }
    },
    "footer": {
      "type": "object",
      "additionalProperties": true
    },
    "socialLinks": {
      "type": "object",
      "additionalProperties": true
    },
    "seo": {
      "type": "object",
      "additionalProperties": true
    },
    "announcements": {
      "type": "array",
      "items": {
        "type": "object",
        "additionalProperties": true
      }
    },
    "siteSettings": {
      "type": "object",
      "additionalProperties": true
    },
    "homeTitle": {
      "type": "string"
    },
    "homeSubtitle": {
      "type": "string"
    },
    "publishTitle": {
      "type": "string"
    },
    "publishSubtitle": {
      "type": "string"
    },
    "packagesJson": {
      "type": "string"
    },
    "authorGuidelinesText": {
      "type": "string"
    },
    "royaltySummary": {
      "type": "string"
    },
    "aboutTitle": {
      "type": "string",
      "description": "Compatibility alias for about.title."
    },
    "aboutSubtitle": {
      "type": "string",
      "description": "Compatibility alias for about.subtitle."
    },
    "aboutStory": {
      "type": "string",
      "description": "Compatibility alias for about.body."
    },
    "aboutMission": {
      "type": "string",
      "description": "Compatibility alias for about.mission."
    },
    "aboutVision": {
      "type": "string",
      "description": "Compatibility alias for about.vision."
    },
    "contactEmail": {
      "type": "string",
      "description": "Compatibility alias for contact.email."
    },
    "contactPhone": {
      "type": "string",
      "description": "Compatibility alias for contact.phone."
    },
    "contactAddress": {
      "type": "string",
      "description": "Compatibility alias for contact.address."
    },
    "contactHours": {
      "type": "string",
      "description": "Compatibility alias for contact.hours."
    },
    "faqsJson": {
      "type": "string",
      "description": "JSON-string compatibility alias for faq."
    }
  }
}
~~~

### CourierAssignRequest

Media type `application/json`.

- `provider` · string, optional in schema
- `serviceName` · string, optional in schema
- `courierName` · string, optional in schema. Compatibility alias for serviceName.
- `trackingNumber` · string, optional in schema
- `trackingUrl` · string, optional in schema
- `estimatedDelivery` · string (date-time), optional in schema

Example request

~~~json
{
  "provider": "manual",
  "serviceName": "Manual Courier",
  "trackingNumber": "MAN-123456",
  "trackingUrl": "/track/MAN-123456",
  "estimatedDelivery": "2026-07-15T10:00:00.000Z"
}
~~~

### EditorialNotesRequest

Media type `application/json`.

- `notes` · string, optional in schema. Optional admin notes. Runtime supplies a default when omitted.

Example request

~~~json
{
  "notes": "Approved after editorial review."
}
~~~

### EditorialReasonRequest

Media type `application/json`.

- `reason` · string, optional in schema. Optional admin reason. Runtime supplies a default when omitted.

Example request

~~~json
{
  "reason": "Please upload a higher-resolution cover image."
}
~~~

### ForgotPasswordRequest

Media type `application/json`.

- `email` · string (email), required

Example request

~~~json
{
  "type": "object",
  "required": [
    "email"
  ],
  "properties": {
    "email": {
      "type": "string",
      "format": "email"
    }
  }
}
~~~

### GoogleLoginRequest

Media type `application/json`.

- `credential` · string, required. Google Identity Services ID token. Backend verifies signature, expiry, issuer, and audience against GOOGLE_CLIENT_ID.

Example request

~~~json
{
  "credential": "<GOOGLE_ID_TOKEN>"
}
~~~

### LoginRequest

Media type `application/json`.

- `email` · string (email), required
- `password` · string, required

Example request

~~~json
{
  "email": "user@example.com",
  "password": "StrongPass123!"
}
~~~

### LogoutRequest

Media type `application/json`.

- `refreshToken` · string, optional in schema. Refresh token to revoke. Optional when bearer token is supplied.
- `all` · boolean, optional in schema. Revoke all active sessions for the authenticated user.

Example request

~~~json
{
  "type": "object",
  "properties": {
    "refreshToken": {
      "type": "string",
      "description": "Refresh token to revoke. Optional when bearer token is supplied."
    },
    "all": {
      "type": "boolean",
      "default": false,
      "description": "Revoke all active sessions for the authenticated user."
    }
  }
}
~~~

### ManualRoyaltyCreateRequest

Media type `application/json`.

- `authorId` · string, required
- `periodStart` · string (date-time), optional in schema
- `periodEnd` · string (date-time), optional in schema
- `note` · string, optional in schema
- `items` · array of object, required
- `items[].bookId` · string, optional in schema
- `items[].bookTitle` · string, required
- `items[].royaltyPerBook` · number, required
- `items[].unitsSold` · integer, required

### ManualRoyaltyVoidRequest

Media type `application/json`.

- `reason` · string, required

### MultipartDocumentRequest

Media type `multipart/form-data`.

- `document` · string (binary), required. Multipart field name: document. Allowed MIME types: application/pdf, application/msword, application/vnd.openxmlformats-officedocument.wordprocessingml.document. Default max size: 25MB unless UPLOAD_MAX_BYTES is configured.

### MultipartImageRequest

Media type `multipart/form-data`.

- `image` · string (binary), required. Multipart field name: image. Allowed MIME types: image/jpeg, image/png, image/webp, image/gif. Default max size: 25MB unless UPLOAD_MAX_BYTES is configured.

### MultipartSpotlightCreateRequest

Media type `multipart/form-data`.

- `image` · string (binary), required. JPG, PNG, or WebP; maximum 10 MB.
- `author_name` · string, required
- `caption` · string, optional in schema
- `authorId` · string, optional in schema. Optional active author User ObjectId.
- `sortOrder` · number, optional in schema
- `isActive` · boolean, optional in schema

### MultipartSpotlightUpdateRequest

Media type `multipart/form-data`.

- `image` · string (binary), optional in schema. Optional replacement JPG, PNG, or WebP; maximum 10 MB.
- `author_name` · string, optional in schema
- `caption` · string, optional in schema
- `authorId` · string, optional in schema. Optional active author User ObjectId. Empty value removes the link.
- `sortOrder` · number, optional in schema
- `isActive` · boolean, optional in schema

### NotificationRetryRequest

Media type `application/json`.

- `reason` · string, optional in schema
- `force` · boolean, optional in schema

Example request

~~~json
{
  "reason": "Retry after provider recovery",
  "force": false
}
~~~

### OrderCreateRequest

Media type `application/json`.

- `items` · array of object, required
- `items[].book` · string, required. Book ObjectId.
- `items[].quantity` · integer, required
- `shippingAddress` · object, required
- `shippingAddress.fullName` · string, required
- `shippingAddress.addressLine1` · string, required
- `shippingAddress.addressLine2` · string, optional in schema
- `shippingAddress.city` · string, required
- `shippingAddress.state` · string, optional in schema
- `shippingAddress.postalCode` · string, required
- `shippingAddress.country` · string, required
- `shippingAddress.email` · string (email), optional in schema. Optional delivery/contact email.
- `shippingAddress.phone` · string, optional in schema. Customer mobile/contact number. Preferred field for new frontend checkout.
- `shippingAddress.mobile` · string, optional in schema. Compatibility alias accepted and normalized to phone.
- `shippingAddress.mobileNumber` · string, optional in schema. Compatibility alias accepted and normalized to phone.
- `customerEmail` · string (email), optional in schema. Optional top-level contact email copied to the order.
- `email` · string (email), optional in schema. Compatibility alias for customerEmail.
- `customerPhone` · string, optional in schema. Optional top-level contact/mobile number copied to the order.
- `phone` · string, optional in schema. Compatibility alias for customerPhone.
- `paymentMethod` · string, optional in schema

Example request

~~~json
{
  "items": [
    {
      "book": "66b4f5a2a44d2c0012a9c101",
      "quantity": 2
    }
  ],
  "shippingAddress": {
    "fullName": "Ghani Khan",
    "addressLine1": "12 MG Road",
    "addressLine2": "Near Central Mall",
    "city": "Bengaluru",
    "state": "Karnataka",
    "postalCode": "560001",
    "country": "India"
  },
  "paymentMethod": "UPI"
}
~~~

### PaymentActionRequest

Media type `application/json`.

- `reason` · string, optional in schema
- `metadata` · object, optional in schema

Example request

~~~json
{
  "reason": "Approved after manual verification",
  "metadata": {
    "source": "admin-dashboard"
  }
}
~~~

### PaymentVerificationRequest

Media type `application/json`.

- `utr` · string, required

Example request

~~~json
{
  "utr": "UPI1234567890"
}
~~~

### PublishingTermsAcceptanceRequest

Media type `application/json`.

- `version` · string, required. Exact current version returned by GET /api/publishing-terms.

### PublishPackageCreateRequest

Media type `application/json`.

- `name` · string, required
- `description` · string, required
- `price` · number, required
- `features` · array of string, optional in schema
- `tagline` · string, optional in schema
- `highlighted` · boolean, optional in schema
- `badge` · string, optional in schema
- `sortOrder` · number, optional in schema
- `isActive` · boolean, optional in schema

Example request

~~~json
{
  "name": "Professional Publishing",
  "description": "Editing, cover design and publishing support.",
  "price": 15000,
  "features": [
    "Editorial review",
    "Cover design",
    "ISBN support"
  ],
  "isActive": true
}
~~~

### PublishPackageUpdateRequest

Media type `application/json`.

- `name` · string, optional in schema
- `description` · string, optional in schema
- `price` · number, optional in schema
- `features` · array of string, optional in schema
- `tagline` · string, optional in schema
- `highlighted` · boolean, optional in schema
- `badge` · string, optional in schema
- `sortOrder` · number, optional in schema
- `isActive` · boolean, optional in schema

Example request

~~~json
{
  "price": 17500,
  "features": [
    "Editorial review",
    "Cover design",
    "ISBN support",
    "Marketing consultation"
  ],
  "isActive": true
}
~~~

### PublishRequestCreate

Media type `application/json`.

- `title` · string, required
- `genre` · string, required
- `wordCount` · integer, required
- `packageId` · string, required. PublishPackage ObjectId.
- `fileUrl` · string (uri), required

Example request

~~~json
{
  "title": "My Manuscript",
  "genre": "Business",
  "wordCount": 65000,
  "packageId": "66b4f5a2a44d2c0012a9c104",
  "fileUrl": "https://res.cloudinary.com/demo/raw/upload/manuscript.pdf"
}
~~~

### QRRegenerateRequest

Media type `application/json`.

- `force` · boolean, optional in schema
- `reason` · string, optional in schema

Example request

~~~json
{
  "force": true,
  "reason": "Customer requested a fresh QR"
}
~~~

### RefreshTokenRequest

Media type `application/json`.

- `refreshToken` · string, optional in schema. Opaque refresh token issued by login/register/reset-password.

Example request

~~~json
{
  "type": "object",
  "properties": {
    "refreshToken": {
      "type": "string",
      "description": "Opaque refresh token issued by login/register/reset-password."
    }
  }
}
~~~

### RegisterRequest

Media type `application/json`.

- `name` · string, required
- `email` · string (email), required
- `password` · string, required

Example request

~~~json
{
  "name": "Ghani Reader",
  "email": "user@example.com",
  "password": "StrongPass123!"
}
~~~

### RejectPaymentRequest

Media type `application/json`.

- `reason` · string, optional in schema

Example request

~~~json
{
  "reason": "UTR could not be verified"
}
~~~

### ResetPasswordRequest

Media type `application/json`.

- `password` · string, required

Example request

~~~json
{
  "type": "object",
  "required": [
    "password"
  ],
  "properties": {
    "password": {
      "type": "string",
      "minLength": 6
    }
  }
}
~~~

### ReviewModerationRequest

Media type `application/json`.

- `status` · approved / pending / rejected, required

Example request

~~~json
{
  "type": "object",
  "required": [
    "status"
  ],
  "properties": {
    "status": {
      "type": "string",
      "enum": [
        "approved",
        "pending",
        "rejected"
      ]
    }
  }
}
~~~

### ReviewRequest

Media type `application/json`.

- `book` · string, optional in schema
- `rating` · integer, optional in schema
- `comment` · string, optional in schema

Example request

~~~json
{
  "type": "object",
  "properties": {
    "book": {
      "type": "string"
    },
    "rating": {
      "type": "integer",
      "minimum": 1,
      "maximum": 5
    },
    "comment": {
      "type": "string"
    }
  }
}
~~~

### SavedAddressesRequest

Media type `application/json`.

- `addresses` · array of SavedAddress, required

Example request

~~~json
{
  "addresses": [
    {
      "label": "Home",
      "fullName": "Ghani Khan",
      "addressLine1": "12 MG Road",
      "addressLine2": "Near Central Mall",
      "city": "Bengaluru",
      "postalCode": "560001",
      "country": "India",
      "phone": "9000000000",
      "isDefault": true
    }
  ]
}
~~~

### SettlementCancelRequest

Media type `application/json`.

- `reason` · string, optional in schema

Example request

~~~json
{
  "reason": "Incorrect settlement period selected."
}
~~~

### SettlementCreateRequest

Media type `application/json`.

- `authorId` · string, required. Author user ObjectId.
- `periodStart` · string (date-time), required
- `periodEnd` · string (date-time), required

Example request

~~~json
{
  "authorId": "66b4f5a2a44d2c0012a9c105",
  "periodStart": "2026-08-01T00:00:00.000Z",
  "periodEnd": "2026-08-31T23:59:59.999Z"
}
~~~

### SettlementMarkPaidRequest

Media type `application/json`.

- `paymentMethod` · MANUAL_BANK_TRANSFER / MANUAL_UPI / CHEQUE / OTHER, optional in schema
- `transactionReference` · string, required. External/manual payout reference recorded by admin.
- `paidAt` · string (date-time), optional in schema. Optional. Defaults to current server time.
- `notes` · string, optional in schema

Example request

~~~json
{
  "paymentMethod": "MANUAL_BANK_TRANSFER",
  "transactionReference": "BANK-UTR-123456789",
  "paidAt": "2026-09-02T10:30:00.000Z",
  "notes": "Paid through manual bank transfer."
}
~~~

### SettlementPreviewRequest

Media type `application/json`.

- `authorId` · string, required. Author user ObjectId.
- `from` · string (date-time), optional in schema. Optional sales window start.
- `to` · string (date-time), optional in schema. Optional sales window end.

Example request

~~~json
{
  "authorId": "66b4f5a2a44d2c0012a9c105",
  "from": "2026-08-01T00:00:00.000Z",
  "to": "2026-08-31T23:59:59.999Z"
}
~~~

### ShipmentCancelRequest

Media type `application/json`.

- `reason` · string, optional in schema

Example request

~~~json
{
  "reason": "Customer cancelled before dispatch"
}
~~~

### StatusUpdateRequest

Media type `application/json`.

- `status` · string, required
- `reason` · string, optional in schema
- `description` · string, optional in schema
- `location` · string, optional in schema
- `occurredAt` · string (date-time), optional in schema

Example request

~~~json
{
  "status": "Processing",
  "reason": "Status updated by admin"
}
~~~

### UserRoleRequest

Media type `application/json`.

- `role` · user / visitor / reader / author / admin, required. user is normalized to reader for frontend compatibility.

Example request

~~~json
{
  "type": "object",
  "required": [
    "role"
  ],
  "properties": {
    "role": {
      "type": "string",
      "enum": [
        "user",
        "visitor",
        "reader",
        "author",
        "admin"
      ],
      "description": "user is normalized to reader for frontend compatibility."
    }
  }
}
~~~

### UserStatusRequest

Media type `application/json`.

- `isActive` · boolean, required

Example request

~~~json
{
  "type": "object",
  "required": [
    "isActive"
  ],
  "properties": {
    "isActive": {
      "type": "boolean"
    }
  }
}
~~~

### UserUpdateRequest

Media type `application/json`.

- `name` · string, optional in schema
- `bio` · string, optional in schema. Accepted by controller but currently not persisted in User schema.
- `profilePicture` · string (uri), optional in schema

Example request

~~~json
{
  "name": "Ghani Khan",
  "profilePicture": "https://example.com/profile.jpg"
}
~~~

### WishlistRequest

Media type `application/json`.

- `bookId` · string, required

Example request

~~~json
{
  "bookId": "66b4f5a2a44d2c0012a9c101"
}
~~~
