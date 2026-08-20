WITH target_department AS (
    SELECT "id"
    FROM "departments"
    WHERE "slug" = 'opaski'
),
status_seed AS (
    SELECT *
    FROM (VALUES
        ('CUTTING_IN_PROGRESS', 'W trakcie cięcia', '#2563eb', 10, false),
        ('IN_PROGRESS', 'W trakcie produkcji', '#f59e0b', 20, false),
        ('DONE', 'Do malowania', '#10b981', 30, false),
        ('PAINTING_IN_PROGRESS', 'W trakcie malowania', '#7c3aed', 40, false),
        ('PACKED', 'Spakowane', '#0f766e', 50, true)
    ) AS seed("code", "label", "color", "sort_order", "is_terminal")
),
upserted_statuses AS (
    INSERT INTO "workflow_statuses" (
        "scope",
        "department_id",
        "code",
        "label",
        "color",
        "icon",
        "sort_order",
        "is_default",
        "is_terminal",
        "active",
        "updated_at"
    )
    SELECT
        'department_item',
        target_department."id",
        status_seed."code",
        status_seed."label",
        status_seed."color",
        NULL,
        status_seed."sort_order",
        false,
        status_seed."is_terminal",
        true,
        NOW()
    FROM target_department
    CROSS JOIN status_seed
    ON CONFLICT ("scope", "department_id", "code")
    WHERE "department_id" IS NOT NULL
    DO UPDATE SET
        "label" = EXCLUDED."label",
        "color" = EXCLUDED."color",
        "sort_order" = EXCLUDED."sort_order",
        "is_terminal" = EXCLUDED."is_terminal",
        "active" = true,
        "updated_at" = NOW()
    RETURNING "id", "code"
),
mapped_items AS (
    UPDATE "order_items"
    SET
        "status_id" = CASE
            WHEN old_status."code" = 'DONE' THEN packed_status."id"
            ELSE production_status."id"
        END,
        "finished_at" = CASE
            WHEN old_status."code" = 'DONE' THEN COALESCE("order_items"."finished_at", NOW())
            ELSE NULL
        END,
        "finished_by_id" = CASE
            WHEN old_status."code" = 'DONE' THEN "order_items"."finished_by_id"
            ELSE NULL
        END,
        "updated_at" = NOW()
    FROM "workflow_statuses" old_status
    CROSS JOIN upserted_statuses production_status
    CROSS JOIN upserted_statuses packed_status
    WHERE "order_items"."status_id" = old_status."id"
      AND old_status."scope" = 'department_item'
      AND old_status."department_id" = (SELECT "id" FROM target_department)
      AND old_status."code" IN (
          'BANDS_GUILLOTINE_CUT',
          'MOUNTING_PLATES_GUILLOTINE_CUT',
          'BANDS_LASKOWA_LASER_CUTTING',
          'MOUNTING_PLATES_LASKOWA_LASER_CUTTING',
          'LASER_CUT',
          'PIPE_SAW_CUTTING',
          'ROD_CUTTING',
          'THREADED_ROD_CUTTING',
          'INITIAL_BENDING',
          'FINAL_BENDING',
          'FLATTENING_PRESSING',
          'MOUNTING_PLATES_BENDING',
          'BAND_ROLLING',
          'BAND_PRESSING',
          'MOUNTING_PLATES_PRESSING',
          'MANUAL_WOODEN_DIE_PROFILING',
          'ARC_PROFILING',
          'MANDREL_BENDING',
          'HOLE_PRESSING',
          'BAND_RESISTANCE_WELDING',
          'MOUNTING_PLATES_RESISTANCE_WELDING',
          'RIVET_NUT_RIVETING',
          'SCREW_RESISTANCE_WELDING',
          'BAND_WELDING',
          'DONE'
      )
      AND production_status."code" = 'IN_PROGRESS'
      AND packed_status."code" = 'PACKED'
    RETURNING "order_items"."id"
)
UPDATE "workflow_statuses"
SET "active" = false,
    "updated_at" = NOW()
WHERE "scope" = 'department_item'
  AND "department_id" = (SELECT "id" FROM target_department)
  AND "code" IN (
      'BANDS_GUILLOTINE_CUT',
      'MOUNTING_PLATES_GUILLOTINE_CUT',
      'BANDS_LASKOWA_LASER_CUTTING',
      'MOUNTING_PLATES_LASKOWA_LASER_CUTTING',
      'LASER_CUT',
      'PIPE_SAW_CUTTING',
      'ROD_CUTTING',
      'THREADED_ROD_CUTTING',
      'INITIAL_BENDING',
      'FINAL_BENDING',
      'FLATTENING_PRESSING',
      'MOUNTING_PLATES_BENDING',
      'BAND_ROLLING',
      'BAND_PRESSING',
      'MOUNTING_PLATES_PRESSING',
      'MANUAL_WOODEN_DIE_PROFILING',
      'ARC_PROFILING',
      'MANDREL_BENDING',
      'HOLE_PRESSING',
      'BAND_RESISTANCE_WELDING',
      'MOUNTING_PLATES_RESISTANCE_WELDING',
      'RIVET_NUT_RIVETING',
      'SCREW_RESISTANCE_WELDING',
      'BAND_WELDING'
  );
