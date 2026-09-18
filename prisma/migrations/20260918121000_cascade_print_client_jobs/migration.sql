ALTER TABLE "print_jobs"
DROP CONSTRAINT IF EXISTS "print_jobs_print_client_id_fkey";

ALTER TABLE "print_jobs"
ADD CONSTRAINT "print_jobs_print_client_id_fkey"
FOREIGN KEY ("print_client_id") REFERENCES "print_clients"("id")
ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "print_jobs"
DROP CONSTRAINT IF EXISTS "print_jobs_claimed_by_client_id_fkey";

ALTER TABLE "print_jobs"
ADD CONSTRAINT "print_jobs_claimed_by_client_id_fkey"
FOREIGN KEY ("claimed_by_client_id") REFERENCES "print_clients"("id")
ON DELETE CASCADE ON UPDATE CASCADE;
