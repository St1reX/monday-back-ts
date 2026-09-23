DELETE FROM "tickets"
WHERE "status_id" IN (63, 64, 65, 66);

DELETE FROM "workflow_statuses"
WHERE "id" IN (63, 64, 65, 66);
