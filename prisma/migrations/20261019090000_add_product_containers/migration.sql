CREATE TABLE "containers" (
    "id" SERIAL NOT NULL,
    "name" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "containers_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "product_containers" (
    "product_id" INTEGER NOT NULL,
    "container_id" INTEGER NOT NULL,
    "quantity" INTEGER NOT NULL,

    CONSTRAINT "product_containers_pkey" PRIMARY KEY ("product_id", "container_id"),
    CONSTRAINT "product_containers_quantity_check" CHECK ("quantity" > 0)
);

CREATE UNIQUE INDEX "containers_name_key" ON "containers"("name");

CREATE INDEX "product_containers_container_id_idx" ON "product_containers"("container_id");

ALTER TABLE "product_containers"
ADD CONSTRAINT "product_containers_product_id_fkey"
FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "product_containers"
ADD CONSTRAINT "product_containers_container_id_fkey"
FOREIGN KEY ("container_id") REFERENCES "containers"("id") ON DELETE CASCADE ON UPDATE CASCADE;
