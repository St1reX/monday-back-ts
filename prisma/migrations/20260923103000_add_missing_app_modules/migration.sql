INSERT INTO "app_modules" ("slug", "name", "description", "sort_order")
VALUES
    ('notifications', 'Powiadomienia', 'Powiadomienia systemowe', 110),
    ('material-inventory', 'Ewidencja materiałów', 'Ewidencja materiałów i stanów magazynowych', 120),
    ('statuses', 'Statusy', 'Zarządzanie statusami workflow', 130),
    ('departments', 'Działy', 'Zarządzanie działami', 140)
ON CONFLICT ("slug") DO NOTHING;
