ALTER TABLE "departments" ADD COLUMN "cutting_pallet_status_id" INTEGER;

CREATE INDEX "departments_cutting_pallet_status_id_idx" ON "departments"("cutting_pallet_status_id");

ALTER TABLE "departments"
ADD CONSTRAINT "departments_cutting_pallet_status_id_fkey"
FOREIGN KEY ("cutting_pallet_status_id") REFERENCES "workflow_statuses"("id")
ON DELETE SET NULL ON UPDATE CASCADE;

UPDATE "departments" AS department
SET "cutting_pallet_status_id" = (
    SELECT status."id"
    FROM "workflow_statuses" AS status
    WHERE status."department_id" = department."id"
      AND status."scope" = 'department_item'
      AND status."active" = true
      AND status."code" = CASE department."slug"
          WHEN 'progi' THEN 'CUT'
          WHEN 'blotniki' THEN 'LASER_CUT'
          WHEN 'ss' THEN 'LASER_CUT'
          WHEN 'opaski' THEN 'IN_PROGRESS'
      END
    ORDER BY status."id"
    LIMIT 1
)
WHERE department."slug" IN ('progi', 'blotniki', 'ss', 'opaski');
