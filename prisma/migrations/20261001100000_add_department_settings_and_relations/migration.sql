ALTER TABLE "departments"
  ADD COLUMN "supervisor_user_id" INTEGER,
  ADD COLUMN "default_print_client_id" INTEGER,
  ADD COLUMN "override_shortage_quantity_with_moq" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "auto_create_print_job_for_shortage" BOOLEAN NOT NULL DEFAULT false;

CREATE INDEX "departments_supervisor_user_id_idx" ON "departments"("supervisor_user_id");
CREATE INDEX "departments_default_print_client_id_idx" ON "departments"("default_print_client_id");

ALTER TABLE "departments"
  ADD CONSTRAINT "departments_supervisor_user_id_fkey"
    FOREIGN KEY ("supervisor_user_id") REFERENCES "app_users"("id")
    ON DELETE SET NULL ON UPDATE CASCADE,
  ADD CONSTRAINT "departments_default_print_client_id_fkey"
    FOREIGN KEY ("default_print_client_id") REFERENCES "print_clients"("id")
    ON DELETE SET NULL ON UPDATE CASCADE;
