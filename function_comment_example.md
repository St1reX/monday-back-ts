/\*\*

- Completes an active shortage for an order item.
-
- Preconditions:
-   - shortage must exist and be active,
-   - related order item must be in a state that allows shortage completion,
-   - user must have access to the relevant department.
-
- Side effects:
-   - updates shortage in DB,
-   - may update related order item state,
-   - emits shortage socket event,
-   - may affect notifications visible to users.
-
- Touches:
-   - Shortages
-   - Orders
-   - Notifications
-   - Sockets
-
- Important:
-   - emit socket only after the DB update succeeds,
-   - changing allowed statuses may affect order flow outside this service.
-
- Why:
-   - shortage completion is tied to the order-item lifecycle,
- so this function must stay consistent with order status rules.
  \*/
