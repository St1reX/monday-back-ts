export const moduleDefinitions = {
    orders: {
        slug: 'orders',
        name: 'Zamowienia',
        description: 'Zamowienia produkcyjne i hurtowe',
        sortOrder: 10,
    },
    shortages: {
        slug: 'shortages',
        name: 'Braki',
        description: 'Braki i uzupelnienia produkcji',
        sortOrder: 20,
    },
    products: {
        slug: 'products',
        name: 'Produkty',
        description: 'Baza produktow, SKU i zalaczniki',
        sortOrder: 30,
    },
    warehouse: {
        slug: 'warehouse',
        name: 'Magazyn',
        description: 'Statusy i widoki magazynowe',
        sortOrder: 40,
    },
    lasers: {
        slug: 'lasers',
        name: 'Lasery',
        description: 'Kolejka, statusy i historia lasera',
        sortOrder: 50,
    },
    administration: {
        slug: 'administration',
        name: 'Administracja',
        description: 'Zarzadzanie uzytkownikami i dostepem',
        sortOrder: 60,
    },
    announcements: {
        slug: 'announcements',
        name: 'Ogloszenia',
        description: 'Ogloszenia i komunikaty',
        sortOrder: 70,
    },
    todoList: {
        slug: 'todo-list',
        name: 'Lista zadań',
        description: 'Zadania do zrobienia i przypisania',
        sortOrder: 80,
    },
    tickets: {
        slug: 'tickets',
        name: 'Zgloszenia',
        description: 'Zgloszenia uzytkownikow',
        sortOrder: 90,
    },
    orderChat: {
        slug: 'order-chat',
        name: 'Czat zamówień',
        description: 'Czat dzialowy, prywatny i historia',
        sortOrder: 100,
    },
    printJobs: {
        slug: 'print-jobs',
        name: 'Druk',
        description: 'Zlecenia druku i klienci drukarek',
        sortOrder: 110,
    },
    materialInventory: {
        slug: 'material-inventory',
        name: 'Ewidencja materiałów',
        description: 'Ewidencja materiałów i stanów magazynowych',
        sortOrder: 120,
    },
    workflowStatuses: {
        slug: 'workflow-statuses',
        name: 'Statusy workflow',
        description: 'Zarządzanie statusami workflow',
        sortOrder: 130,
    },
    departments: {
        slug: 'departments',
        name: 'Działy',
        description: 'Zarządzanie działami',
        sortOrder: 140,
    },
    locations: {
        slug: 'locations',
        name: 'Lokalizacje',
        description: 'Magazyny i zakłady produkcyjne',
        sortOrder: 150,
    },
    drivers: {
        slug: 'drivers',
        name: 'Kierowcy',
        description: 'Zlecenia transportowe i wyzwalacze',
        sortOrder: 160,
    },
} as const;

export const modules = Object.fromEntries(
    Object.entries(moduleDefinitions).map(([key, definition]) => [key, definition.slug]),
) as {
    [Key in keyof typeof moduleDefinitions]: typeof moduleDefinitions[Key]['slug'];
};

export type ModuleSlug = typeof modules[keyof typeof modules];
