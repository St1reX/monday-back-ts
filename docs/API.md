# API documentation

The current backend is `monday-back-ts`; the Vue frontend is in
`../monday-front-vue`. `../monday-legacy/DOKUMENTACJA.md` describes the older
application and its routes, not this backend.

The OpenAPI contract lives in [`openapi.yaml`](./openapi.yaml). The backend serves
Swagger UI at `/docs` and the same contract as JSON at `/docs/openapi.json`.
The default development address in `.env.example` is `http://localhost:3000`.

## Source of truth and current scope

OpenAPI is an incremental contract. It covers these modules:

| Module | Base path |
| --- | --- |
| Authentication and session management | `/auth` |
| Warehouses and production sites | `/locations` |
| Shortages | `/shortages` |
| Health checks | `/health` |
| Daily meme uploads | `/daily-memes` |
| Machines and laser queues | `/machines` |
| Driver transports and automation triggers | `/drivers` |
| Department orders and items | `/orders` |
| Products, production elements and files | `/products` |
| Unassigned DXF files and folders | `/dxf-library` |
| Optima PWP and retail stock operations | `/optima` |
| Warehouse orders, collection, imports and public order views | `/warehouse` |
| Pallets and cutting pallets | Nested under orders |
| Packages and labels | Nested under warehouse orders |
| Material rolls, installation, archiving and documents | `/material-inventory/rolls` |
| Print clients and print jobs | `/print-jobs` |
| Modules, roles and user access | `/permissions` |
| Departments and administrative settings | `/departments` |
| Contractors and courier options | `/contractors` |

Some nested action responses still use a generic object. Do not assume those
schemas enumerate every returned field. Request schemas and explicit response
schemas should be checked against the module's Zod validation, controller,
response types and mapper when changing the implementation.

## Authentication and permissions

Web and mobile clients use server sessions. Preserve and send the `monday.sid`
cookie returned by `/auth/login` or `/auth/register`. Browser clients must send
credentials (`credentials: 'include'` or Axios `withCredentials: true`). Sessions
are stored in Redis and shared with Socket.IO. Changes to access invalidate
sessions through `accessVersion`; an outdated session receives `401`.

Each user has one role and a list of accessible departments. Module access levels
(`read`, `write`, `manage`) come from the role. User creation requires `username`,
`password`, `roleId` and `departmentAccesses: [{ departmentId }]`; user updates
require `roleId` and the complete department access list, with optional `username`.
Use `/permissions/roles` to manage a role's `moduleAccesses`. The administrator
role cannot be edited or deleted, and roles assigned to users cannot be deleted.
Creating a department also grants access to it to every user whose role slug is
`administrator`, in the same transaction. Their `accessVersion` is incremented,
so existing sessions require signing in again to load the new department access.

Integration-specific authentication:

- `/print-jobs/claim` and job complete/failed actions accept the print client's
  `Authorization: Bearer <api-key>` or `apiKey` / `api_key` query parameter.
- `HEAD /optima/retail` accepts the shared `token` query parameter configured by
  `BASELINKER_RETAIL_TOKEN`. It does not require a user session or department access.
- `/warehouse/public/orders/{publicToken}` uses the order's public share token.
- `/health/live` and `/health/ready` are public. `/health/status` requires
  `administration:manage`.

These exceptions do not replace session authentication on other endpoints.

## Small warehouse orders without packages

For `SMALL` orders, both `POST /warehouse/orders` and
`POST /warehouse/orders/import` accept `noContainers`. Omit it or send `null`
to choose **Bez paczek** in the web dialog when starting collection. An explicit
`true` or `false` fixes the mode at creation and skips the dialog. With
`false`, the order uses the regular package workflow.

With `noContainers: true`, starting collection creates the virtual package
`P01`. Collected items go to `P01` automatically, so clients can omit
`packageId`. Items marked ready by production await transport preparation.

- **Web** — `POST /warehouse/orders/{id}/mark-ready-for-transport` assigns all
  items to `P01` and sets `WAITING_FOR_TRANSPORT`. There are no weights, labels
  or print jobs to submit. A subsequent `POST /warehouse/orders/{id}/ship`
  sets `SHIPPED` and archives the warehouse order and its department orders.
- **Mobile shortcut** — Call `POST /warehouse/orders/{id}/ship` directly from
  `IN_PRODUCTION_SHORTAGES` to ship and archive with the existing assignments.

Both paths require every department order to be in a terminal status and reject
orders with any item in `ERROR`. `P01` is read-only and hidden from the public
order view.

## Stock effects when collection ends

`POST /warehouse/orders/{id}/finish-collection` closes the caller's session.
`POST /warehouse/orders/{id}/finish-collection/force` requires `warehouse:manage`
and closes all sessions. The final session transitions the order to
`IN_PRODUCTION_SHORTAGES`. The same database transaction subtracts collected
quantities from Monday's product stock, treating an unset stock as zero, and
increases the production buffer for uncollected items sent to departments.

The same transaction also queues one Optima-only PWP for the dispatched
quantities, grouped by product. If the queue write fails, the transaction rolls
back. The worker sends the PWP after commit. Orders with no new production items
have no PWP submission.

## Optima stock operations

PWP uses `POST /optima/pwp/add` and `POST /optima/pwp/set` with
`{ "products": [{ "productId": 123, "quantity": 2 }] }`. Both require
`warehouse:manage` and access to every product's department. Product IDs must be
unique and quantities must be nonnegative 32-bit integers. Unknown or inaccessible
products are rejected before submission. Adding treats an unset stock as zero;
setting replaces the stock, after the bridge operation completes.

Before updating local stock, PWP sends all products to optima-bridge using
`POST /api/documents/pwp/add` or `POST /api/documents/pwp/set`. Product IDs are
resolved to SKU codes after checking department access. Configure `OPTIMA_BRIDGE_API_URL`,
`OPTIMA_BRIDGE_API_TOKEN` and `OPTIMA_BRIDGE_WAREHOUSE_CODE` in the backend `.env` file.
The request uses Bearer authentication, a unique `Idempotency-Key` per operation,
and the trusted TLS certificate from `certs/optima-bridge.pem`. Certificate and
hostname verification remain enabled. Include the `certs` directory when deploying
the backend and restart the process after replacing the certificate.
The JSON body is
`{ "warehouseCode": "MAGAZYN GŁÓWNY", "items": [{ "sku": "4116101-3", "quantity": 2 }] }`.
The bridge returns HTTP `202` with its operation ID and `Queued` state. Replaying
the same idempotency key and payload must return the original operation ID.
Monday's endpoints return HTTP `202` once they store the job and its items in
PostgreSQL. The response is `{ "operationId": "<Monday operation ID>", "state": "Queued" }`.
Monday's operation ID stays the same throughout processing. The worker stores
the bridge operation ID separately.

`GET /optima/pwp/{operationId}` reads the PWP status from Monday's database,
without calling optima-bridge. Use the `operationId` from the `202` response.
The response contains `id`, `operationId`, `kind` (`add` or `set`), `state`,
`createdAt`, `updatedAt`, nullable `finishedAt` and `items`. Each item contains
`productId`, `skuCode`, `model` and `quantity` captured when the operation was queued.
Product edits or deletion do not change these historical values. For `add`, quantity
is the requested addition; for `set`, it is the requested target stock, not the
quantity produced by the bridge. Older PWP operations have an empty `items` array.
It requires `warehouse:read`
and access to every department involved in the PWP. Missing or inaccessible
operations return `404`.

`GET /optima/pwp` lists stored operations newest first. It requires `warehouse:read`
and applies the same department filter. Use `page` (default `1`) and `pageSize`
(default `25`, maximum `100`). The response contains `items`, `total`, `page`,
`pageSize` and `stats`. The `total` and `stats` counts cover all accessible
documents. The `stats` fields are `inProgress`, `completed` and `needsAttention`.
List entries include `departmentSlugs`. Product positions are available in the
operation details.

The worker claims due jobs on startup, after a local enqueue, and at the next
scheduled attempt. A once-per-minute fallback finds work if a wakeup is missed.
The backend runs one worker in production. It limits itself to four jobs in
flight and one batch per second in memory. PostgreSQL stores the job claims,
which expire after two minutes. Each HTTP request times out after 30 seconds.
The worker backs off status checks for long-running PWP and retries temporary
failures with a growing delay. A permanent submission rejection ends in
`Failed`, while an uncertain outcome after retries ends in `NeedsReconciliation`.

For manual PWP, the worker stores bridge confirmation, then applies the original
ADD/SET quantities and marks the operation `Completed` in one local transaction.
Failed local writes can be retried from that confirmation. For warehouse PWP,
`Completed` updates the operation history. Terminal states save `finishedAt`.
Existing open operations resume status checks using their original bridge ID.
When the bridge confirms a historical open SET with stored items, Monday applies
the requested stock quantities. Confirmed historical ADDs and SETs without
stored items are marked `NeedsReconciliation`.

For rollout, stop all old backend instances before applying the queue migration.
The migration backfills jobs created by the old submission path. Start the new
backend after the migration and Prisma Client generation.

BaseLinker retail uses this compatibility endpoint:

```text
HEAD /optima/retail?token=YOUR_TOKEN&order=12345678
```

`order` is the positive integer BaseLinker order ID. Monday fetches the confirmed
order using `getOrders` with `order_id` and reads each product's SKU and quantity.
The legacy `products` query parameter is no longer accepted as the order input.
Outbound requests require `BASELINKER_API_TOKEN`; this method does not require
`BASELINKER_INVENTORY_ID`. Repeated SKU lines are summed before subtracting stock.
Quantities must be positive 32-bit integers and SKU values must not be empty.
Invalid order data from BaseLinker is rejected without changing local stock.

Known products are updated in one transaction; unknown SKUs are skipped. An order
containing only unknown SKUs also succeeds. An unset stock is treated as zero,
and negative resulting stock is allowed. Success returns `204` with no response
body; invalid authentication returns `401`, a missing or unconfirmed order returns
`404`, and invalid order ID, an empty order or stock/quantity overflow returns
`422`. BaseLinker failures or invalid response data return `502`; missing outbound
API configuration returns `503`.

This endpoint intentionally changes data through `HEAD` to support BaseLinker
automatic actions. Every successful repeat subtracts again; there is no request
deduplication. Responses use `Cache-Control: no-store`. An empty or missing
`BASELINKER_RETAIL_TOKEN` disables access. Application traffic logs mask `token`;
any reverse proxy access logs need their own handling of URL credentials.

## DXF library

The two GET endpoints require read access to Products. Place DXF files in the
`dxf-library` directory alongside `UPLOADS_ROOT_PATH` (default
`public/dxf-library`). Keep this directory outside static file serving.

`GET /dxf-library` reads the folder tree on each request. It skips symbolic
links, dotfiles, hidden directories starting with a dot and non-DXF files.
Pass the returned relative file path as the URL-encoded `path` query parameter
to `GET /dxf-library/file` to fetch the original bytes for preview or download.
No database import, preview files or CSV catalog are required.

`POST /dxf-library/assign` takes the same relative `path` and a `productId`.
It requires write access to Products and membership in the product's department.
The library and product uploads must share a filesystem for the atomic move.
The operation preserves the original filename in the new product attachment
and keeps existing DXFs. Refresh the tree after success or a missing file conflict.

## Request and response details

- IDs are positive integers unless a module schema defines a stricter limit.
- Invalid request data returns `422` with `{ error: [{ path, message, code }] }`.
- Application errors return `{ error: { message, name, details? } }`. `HEAD`
  responses have no body, including errors.
- Uploads use `multipart/form-data`; field names and file restrictions are defined
  by each operation. Product production-element DXF upload uses the `dxf` field.
- `PATCH /products/{id}/stock-settings` accepts a non-empty subset of `moq`,
  `minStock` and `maxStock`. Omitted fields keep their values, and `null` clears a
  field. The operation requires write access to Products and the current department.
- Package weight limits depend on the selected courier and destination. By
  default, the domestic and international limits are respectively 30.5 and 40 kg
  for GLS, and 30 and 25 kg for InPost. The `GLS_MAX_WEIGHT_KG_*` and
  `INPOST_MAX_WEIGHT_KG_*` settings override these limits. A package weight over
  the applicable limit returns `409`.
- Creating a department-order pallet requires both `type` and `ownerUserId`.
  `/orders/{orderId}/pallets/owners` returns eligible owners. Warehouse-pallet
  creation uses a different request without `ownerUserId`.
- Department settings are updated together with department fields through
  `PATCH /departments/{id}`. There is no separate `/{id}/settings` route.
- Creating a material roll chooses its active laser automatically from width and
  hardness. `hardness` may be zero; `laserId` does not override automatic selection.
- `GET /orders/item-statuses` requires the `departmentId` query parameter.
- Routes have no built-in `/api` or `/api/v1` prefix. A reverse proxy may supply
  an external prefix, but clients connecting directly must use the documented paths.
- `*.routes.ts` files are discovered automatically. Their first directory under
  `src/modules`, converted to kebab-case, determines the mount path. Nested
  `*.router.ts` files are mounted explicitly by a parent router.

## Implemented modules not yet covered by OpenAPI

The following modules are intentionally outside the current contract. Check
schemas, controllers and response types before using their routes externally or
adding them to OpenAPI.

| Module | Base path |
| --- | --- |
| Announcements | `/announcements` |
| Order chat | `/chat/orders` |
| Notifications | `/notifications` |
| Todo list | `/todo-list` |
| Schedule | `/schedule` |
| Statistics | `/statistics` |
| Statuses | `/statuses` |
| Tickets | `/tickets` |
| User settings | `/user-settings` |

The Swagger UI endpoints and the Prometheus `/metrics` endpoint are infrastructure
routes and are not included in the domain contract.

## Local backend configuration

Use Node.js 24 LTS (at least 24.15.0), run `npm ci` and copy `.env.example` to `.env` for a new installation.
See the [Node 24 release and deployment guide](NODE24.md) for existing installations.
Configure PostgreSQL (`DATABASE_URL`), Redis sessions (`REDIS_URL`), BullMQ
(`BULLMQ_REDIS_URL`), the session secret, API addresses/ports, SMTP settings,
notification recipients and `GEOAPIFY_API_KEY`. `src/config/env.ts` is the complete
validated configuration; missing required values prevent startup.

The external product catalog uses the separate `EXTERNAL_PRODUCTS_CATALOG_MYSQL_*`
configuration in `src/cron/externalProductsSync/externalProductsSync.config.ts`.
Its synchronization is enabled and runs on startup as well as on its schedule.
`BASELINKER_API_TOKEN` and `BASELINKER_INVENTORY_ID` configure outbound BaseLinker
calls; `BASELINKER_RETAIL_TOKEN` is the separate inbound retail credential.

Relevant commands (listed here for manual use):

| Command | Purpose |
| --- | --- |
| `npm run prisma:full` | Deploy existing Prisma migrations and generate the client |
| `npm run dev` | Start the backend with automatic restart |
| `npm run prisma:generate` | Generate the client without applying migrations |
| `npm run type-check` | Check application types without emitting JavaScript |
| `npm run build` | Generate Prisma Client, compile TypeScript and copy email templates and assets |
| `npm start` | Run the built backend |

Allowed browser origins are declared in `src/config/cors.ts`; setting
`DEV_FRONTEND_URL` alone does not change CORS. For the current local frontend use
`http://localhost:5173`. Production sessions use secure cookies, so production
traffic must reach the application through HTTPS. Socket.IO uses `/socket.io/`.
