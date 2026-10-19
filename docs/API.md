# API documentation

The OpenAPI contract lives in [`openapi.yaml`](./openapi.yaml). The backend serves
the interactive Swagger UI at `/docs` and the same document as JSON at
`/docs/openapi.json`. Open the YAML file in [Swagger Editor](https://editor.swagger.io/)
when you want to edit or generate a client outside the application.

## Source of truth and current scope

`openapi.yaml` is an incremental contract, not a route dump. It contains the
implemented operations for the documented modules, their verified request
validation and the core response shapes for:

- authentication (`/auth`), including registration,
- warehouses and production sites (`/locations`),
- shortages (`/shortages`),
- health checks (`/health`).
- department orders and their items (`/orders`),
- products and their files (`/products`),
- warehouse orders, items and uploads (`/warehouse/orders`),
- pallets and cutting pallets (nested under orders),
- packages and their labels (nested under warehouse orders),
- material inventory rolls, including installation, archiving and documents
  (`/material-inventory/rolls`).
- print clients and print jobs, including the print-client API-key workflow
  (`/print-jobs`),
- permission modules and user access assignments (`/permissions`),
- departments and their administrative settings (`/departments`),
- order contractors and courier options (`/contractors`).

Small nested action responses that repeat an internal resource are intentionally
shown as a generic object for now. Their route, method, parameters and request
payload are already contractual; the detailed response object can be expanded
without changing the endpoint contract.

The shortage module supports session-authenticated creation with
`source: "mobile app"`, filtering, status changes, archiving and image uploads.

The API currently uses server sessions, not Bearer tokens. A mobile application
must preserve and send the cookie returned by `/auth/login` (`credentials:
'include'` for browser-like clients). The print-client integration endpoints
(`/print-jobs/claim` and the complete/failed actions) accept their client key
as `Authorization: Bearer <api-key>` or as `apiKey` / `api_key` query
parameters; it is not a replacement for session authentication.

## Implemented modules not yet covered by OpenAPI

These routes are implemented. Add a module to `openapi.yaml` only after checking
both its Zod request schema and controller response type.

| Module | Base path |
| --- | --- |
| Announcements | `/announcements` |
| Czat zamówień | `/chat/orders` |
| Lasers | `/lasers` |
| Notifications | `/notifications` |
| Projects | `/projects` |
| Schedule | `/schedule` |
| Statistics | `/statistics` |
| Statuses | `/statuses` |
| Tickets | `/tickets` |
| User settings | `/user-settings` |

Do not treat this table as an API contract. Before using one of these modules
outside the web application, document its request Zod schema and controller
response in `openapi.yaml`.

## Conventions confirmed by the backend

- Identifiers in path parameters are positive integers unless a module's Zod
  schema says otherwise.
- Invalid request data returns `422` with `{ error: [{ path, message, code }] }`.
- Application errors return `{ error: { message, name, details? } }`.
- File uploads use `multipart/form-data`; the upload field name is declared in
  the OpenAPI operation.
- The server exposes no `/api/v1` prefix today. Do not invent one in a mobile
  client; versioning needs a separate migration decision.
- Every router is mounted automatically at `/<module-name>` from its
  `*.routes.ts` filename. Nested routers may add segments beneath that path;
  Swagger remains the source of truth only for routes explicitly present in
  `openapi.yaml`.
