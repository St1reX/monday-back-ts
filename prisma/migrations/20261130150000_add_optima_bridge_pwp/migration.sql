CREATE TYPE "OptimaBridgePwpKind" AS ENUM ('add', 'set');
CREATE TYPE "OptimaBridgePwpState" AS ENUM ('Queued', 'Validating', 'CreatingPwp', 'Completed', 'Failed', 'NeedsReconciliation');

CREATE TABLE "optima_bridge_pwp" (
    "id" SERIAL NOT NULL,
    "operation_id" TEXT NOT NULL,
    "kind" "OptimaBridgePwpKind" NOT NULL,
    "state" "OptimaBridgePwpState" NOT NULL,
    "department_slugs" TEXT[],
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "finished_at" TIMESTAMP(3),
    CONSTRAINT "optima_bridge_pwp_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "optima_bridge_pwp_operation_id_key" ON "optima_bridge_pwp"("operation_id");
