## Zasady Projektu

- Pisz prosto i czytelnie. Nie dodawaj warstw, helperów, mapperów ani abstrakcji bez realnej potrzeby.
- Trzymaj istniejącą infrastrukturę. Legacy upraszczaj, nie przenoś bałaganu 1:1 i nie dodawaj pomostów bez zgody.
- Moduły pisz przepływem: `routes -> controller -> schemas -> service -> repository -> prisma`.
- `routes`: tylko endpointy i middleware. `controller`: Zod dla `params/query/body`, `req/res`, `try/catch next(error)`. `service`: logika biznesowa i ręczne `AppError`. `repository`: Prisma, include/select, transakcje. `mapper`: tylko DB -> response.
- Typy requestów i response’ów rozdzielaj w `/types`, np. `module.request.types.ts` i `module.response.types.ts`.
- Kontrakt API: create/update/get zwracają obiekt, getAll listę obiektów, delete `{ message: string }`. Nie opakowuj pojedynczego zasobu w `{ item }`.
- Backend nie buduje fallbacków pod UI typu `"Brak"`; brak wartości to `null`.
- Nie twórz snapshotowych endpointów, jeśli domenowo istnieją akcje typu add, patch, delete, install.
- Nie dodawaj barrel files `index.ts`, jeśli import z konkretnego pliku jest czytelny.
- Nie uruchamiaj aplikacji ani testów, chyba że użytkownik o to poprosi.
- Przy większych zmianach sprawdzaj martwy kod, zbędne importy i pozostałości po starej implementacji; pewny dead code usuwaj.
- Jeśli decyzja jest architektonicznie szkodliwa, zatrzymaj się i powiedz przed implementacją.
