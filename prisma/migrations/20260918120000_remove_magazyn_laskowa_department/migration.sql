DELETE FROM "print_jobs"
WHERE "department_id" = (
    SELECT "id"
    FROM "departments"
    WHERE "slug" = 'magazyn-laskowa'
);

DELETE FROM "print_clients"
WHERE "name" = 'MAGAZYN';

DELETE FROM "departments"
WHERE "slug" = 'magazyn-laskowa';
