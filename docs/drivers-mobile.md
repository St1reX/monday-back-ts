# Drivers — kontrakt dla aplikacji mobilnej

Pełny kontrakt HTTP jest w [openapi.yaml](openapi.yaml), w sekcji **Drivers**.
Po uruchomieniu backendu jest też dostępny przez `/docs` i `/docs/openapi.json`.
Ścieżki poniżej są względne do adresu backendu — bez dodatkowego prefiksu `/api`.

## Logowanie i dostęp

1. `POST /auth/login` z JSON-em `{"username":"...","password":"..."}`.
2. Zachowaj cookie `monday.sid` z `Set-Cookie` w cookie jar.
3. Wysyłaj cookie przy żądaniach HTTP i podczas połączenia Socket.IO.
4. `GET /auth/me` zwraca konto, rolę i uprawnienia w `{ "user": ... }`.

Socket.IO używa tej samej sesji co HTTP. Nie przyjmuje `userId`, roli ani tokena logowania w payloadzie socketowym.
Cookie jar klienta HTTP nie musi być automatycznie współdzielony z biblioteką Socket.IO: dopilnuj przekazania cookie zarówno dla polling, jak i WebSocket.
W produkcji cookie wymaga HTTPS. Nie zapisuj na sztywno wartości cookie ani jego domeny.

| Operacja | Wymagania |
| --- | --- |
| Lista i szczegóły transportów | `drivers:read` lub wyższy poziom |
| Ręczne zlecenie | `drivers:write` lub `manage`; dostęp do wybranego działu, chyba że konto ma `drivers:manage` |
| Przyjęcie, odbiór, dostawa | `drivers:write` lub `manage` oraz rola o slugu `driver` |
| Konfiguracja triggerów | `drivers:manage` |

Odbiór i dostawę potwierdza wyłącznie kierowca przypisany do transportu.
Administrator bez roli `driver` nie wykonuje akcji kierowcy.
Kierowca ma dostęp do kolejki między działami; nie potrzebuje osobnego dostępu do każdego działu, żeby odebrać lub dostarczyć przypisany transport.

## HTTP

| Metoda i ścieżka | Wynik |
| --- | --- |
| `GET /drivers/transports` | Tablica transportów |
| `GET /drivers/transports/:id` | Pojedynczy transport |
| `POST /drivers/transports` | Nowe ręczne zlecenie, HTTP 201 |
| `POST /drivers/transports/:id/accept` | Przyjęcie przez zalogowanego kierowcę |
| `POST /drivers/transports/:id/pickup` | Potwierdzenie odbioru całego transportu |
| `POST /drivers/transports/:id/deliver` | Potwierdzenie dostawy całego transportu |

Akcje `accept`, `pickup`, `deliver` nie przyjmują danych biznesowych: wyślij `{}` albo pomiń body.
Nie wysyłaj `driverId`, statusu ani listy palet. Serwer ustala kierowcę z sesji, a skład transportu jest zamknięty.
Akcje zwracają HTTP 200 i aktualny obiekt transportu, bez opakowania `{ item: ... }`.

### Lista i stronicowanie

Filtry opcjonalne:

- `status`: `pending`, `accepted`, `picked_up`, `delivered`;
- `source`: `manual` albo `automatic`;
- `departmentId`, `driverId`;
- `mine=true`: transporty przypisane do zalogowanego użytkownika; nie łącz z `driverId`;
- `limit`: domyślnie 100, od 1 do 200;
- `beforeId`: następna strona, przekazana jako ostatnie ID z poprzedniej strony.

Lista jest sortowana malejąco po ID. Nie zwraca obiektu z `items`, licznika ani kursora.
Przy pobieraniu następnej strony zachowaj pozostałe filtry. Pusta tablica kończy listę.
Po powrocie aplikacji na pierwszy plan albo ponownym połączeniu socketu odśwież także pierwszą stronę.

Przykłady:

```text
GET /drivers/transports?status=pending
GET /drivers/transports?mine=true&status=accepted
GET /drivers/transports?mine=true&status=picked_up
GET /drivers/transports?status=pending&limit=50&beforeId=123
```

### Ręczne zlecenie

```json
{
  "departmentId": 1,
  "pickupProductionSiteId": 2,
  "deliveryWarehouseId": 3,
  "notes": "Dwie skrzynie z detalami do odbioru przy bramie.",
  "weightKg": 250
}
```

Opis `notes` jest wymagany i ma od 1 do 5000 znaków po usunięciu skrajnych spacji.
Waga jest opcjonalna (`null` lub pominięta); podana wartość musi być liczbą nieujemną.
Dla każdego końca trasy wybierz dokładnie jedno pole: `...WarehouseId` albo `...ProductionSiteId`.
Drugie pole może być pominięte lub mieć `null`. Odbiór i dostawa muszą wskazywać różne lokalizacje.
ID magazynów i zakładów należą do osobnych tabel: magazyn 2 i zakład 2 to różne miejsca.

Ręczne zlecenie ma `source=manual`, `triggerId=null` i `pallets=[]`.
Nie przyjmuje palet i nie przechodzi przez triggery.
`POST /drivers/transports` tworzy nowy zasób przy każdym wywołaniu; nie ponawiaj go automatycznie po timeout bez sprawdzenia, czy pierwsze żądanie zostało zapisane.

### Obiekt transportu

Komplet pól opisuje schemat `DriverTransport` w OpenAPI. Najważniejsze:

- `id`, `source`, `departmentId`, `department`, `triggerId`;
- `status` — obiekt statusu; logikę interfejsu opieraj na `status.code`, nie na ID lub etykiecie;
- `driverId`, `driver` oraz `createdById`, `creator`; brak powiązania to `null`;
- cztery ID lokalizacji i odpowiadające im obiekty `pickupWarehouse`, `pickupProductionSite`, `deliveryWarehouse`, `deliveryProductionSite`;
- obiekty lokalizacji zawierają nazwę, adres i współrzędne; brakujące dane adresowe mogą być `null`;
- `notes`, `weightKg`;
- `pallets`: tablica `{ id, name, type, weightKg, status }`;
- `acceptedAt`, `pickedUpAt`, `deliveredAt`, `createdAt`, `updatedAt`.

Daty są stringami ISO 8601 w UTC. Daty niewykonanych akcji mają `null`.
Wagi w transporcie i jego pozycjach są zapisane przy utworzeniu ładunku. Status palety jest aktualny.
`type` palety może mieć `EuPaleta`, `Skrzynia` albo `null`, np. dla palety zbiorczej.
Automat utworzony przez cron ma `creator=null` i `createdById=null`.

## Statusy i ponowienia akcji

| Akcja | Transport przed → po | Palety po akcji |
| --- | --- | --- |
| Utworzenie | → `pending` | `waiting_for_driver_pickup` |
| `accept` | `pending` → `accepted` | Nadal `waiting_for_driver_pickup` |
| `pickup` | `accepted` → `picked_up` | `picked_up_by_driver` |
| `deliver` | `picked_up` → `delivered` | `delivered_by_driver` |

Statusy transportu mają scope `driver_transport`, a palety scope `pallet`.
Ręczne zlecenie przechodzi te same statusy, ale nie zmienia palet ani zamówień.
Nie ma rezygnacji, częściowego odbioru, częściowej dostawy ani edycji składu.

Akcje kierowcy można ponawiać po utracie odpowiedzi. Powtórzenie już wykonanej akcji przez tego samego kierowcę zwraca aktualny transport:
nie zmienia dat, nie cofa statusu i nie wysyła ponownie zdarzeń.
Przykładowo ponowiony `pickup` po zakończonej dostawie zwróci transport `delivered`.
Dwie osoby nie przyjmą tego samego transportu. Inny kierowca dostanie 409 przy próbie przejęcia lub 403 przy próbie potwierdzenia odbioru/dostawy.
Nie zakładaj, że timeout oznacza brak zapisu. Po timeout możesz pobrać szczegóły albo ponowić tę samą akcję kierowcy.

## Socket.IO

- Namespace: `/`.
- Path: `/socket.io/`.
- Protokół: Socket.IO zgodny z serwerem v4; zwykły klient WebSocket nie wystarczy.
- Użyj cookie sesji z logowania. Połączenie bez aktualnej sesji jest odrzucane przez `connect_error`.
- Obsługuj `auth:logout`: zamknij socket i wróć do logowania.

Drivers korzysta ze zwykłego mechanizmu presence, tak jak pozostałe moduły.
Po każdym `connect`, również po reconnect, wyślij:

```javascript
socket.emit('page_presence', {
  action: 'enter',
  page: 'drivers',
  tab: 'transports',
  clientId: '<identyfikator instancji aplikacji>'
});
```

`page: 'drivers'` dołącza do `presence:page:drivers`. Zdarzenia transportów trafiają do tego pokoju niezależnie od wartości `tab`.
Przy opuszczaniu strony wyślij `page_presence` z `action: 'leave'` i tym samym `page`/`tab`.
Jeśli aplikacja ma równolegle aktywny inny widok, może użyć istniejącego `page_presence_subscribe` dla strony `drivers`.

Nie ma dodatkowej kontroli uprawnień przy subskrypcji lub emisji zdarzeń Drivers.
Pozostaje wspólne logowanie sesją dla połączeń Socket.IO, a pobieranie danych i wykonywanie akcji HTTP wymaga uprawnień opisanych wyżej.

| Zdarzenie serwera | Znaczenie |
| --- | --- |
| `drivers:transport_created` | Utworzono transport ręczny lub automatyczny |
| `drivers:transport_accepted` | Kierowca przyjął transport |
| `drivers:transport_picked_up` | Potwierdzono odbiór całego transportu |
| `drivers:transport_delivered` | Potwierdzono dostawę całego transportu |

Wszystkie zdarzenia mają ten sam payload:

```json
{
  "transportId": 123,
  "departmentId": 1,
  "source": "automatic",
  "driverId": 7,
  "statusCode": "picked_up",
  "palletIds": [41, 42],
  "updatedAt": "2026-11-10T09:15:00.000Z",
  "actor": { "id": 7, "username": "kierowca" }
}
```

`actor` jest `null` dla automatycznego utworzenia przez cron. Przy utworzeniu `driverId=null`.
Zdarzenie trafia do wszystkich połączeń subskrybujących stronę `drivers`.
Każde urządzenie, które ma otrzymywać aktualizacje, musi dołączyć przez presence. Nie ma dodatkowej wysyłki do prywatnych pokoi autora lub kierowcy.

### Synchronizacja

Zdarzenia są emitowane dopiero po zatwierdzeniu transakcji. Wycofana operacja i ponowienie już wykonanej akcji nie wysyłają zdarzenia zmiany.
Payload jest sygnałem odświeżenia, a nie pełnym stanem transportu.

1. Zarejestruj listenery przed połączeniem i przed pobraniem list.
2. Po każdym `connect`, również po reconnect, ponownie dołącz przez presence i pobierz kolejkę, własne aktywne transporty oraz aktualnie otwarte szczegóły przez HTTP.
3. Po zdarzeniu odśwież odpowiednie listy/szczegóły. Przy serii zdarzeń można połączyć odświeżenia.
4. Jeśli zdarzenie przyszło w trakcie pobierania, zaplanuj kolejne odświeżenie po zakończeniu żądania; nie zgub go przez samą flagę `isLoading`.
5. Po własnej akcji wykorzystaj obiekt z odpowiedzi HTTP. Socket może dotrzeć przed odpowiedzią HTTP lub po niej.
6. Nie nadpisuj lokalnego pełnego obiektu samym `statusCode` ze zdarzenia — współbieżne zdarzenia mogą dotrzeć w innej kolejności niż operacje w bazie.
7. Po wznowieniu aplikacji przez system telefonu pobierz stan przez HTTP, nawet jeśli socket wygląda na połączony.

Nie ma historii ani gwarancji odtworzenia pominiętych zdarzeń. Socket.IO nie zastępuje powiadomień push dla zamkniętej aplikacji.
Błąd emisji socketowej nie cofa zapisanej operacji HTTP.

## Błędy

| HTTP | Obsługa |
| --- | --- |
| 401 | Brak aktualnej sesji — ponowne logowanie |
| 403 | Brak uprawnień/roli albo transport przypisany do innego kierowcy |
| 404 | Transport, dział lub lokalizacja nie istnieją |
| 409 | Transport już przejęty, niepoprawna kolejność, niespójny status palet albo brak wymaganej konfiguracji statusów |
| 422 | Niepoprawne pola, trasa lub limity |
| 500 | Błąd serwera; stan po niejednoznacznej odpowiedzi ustal przez GET przed kolejną decyzją |

Błędy biznesowe:

```json
{ "error": { "message": "Najpierw potwierdź odbiór transportu.", "name": "Conflict" } }
```

Błędy pól Zod:

```json
{ "error": [{ "path": "weightKg", "message": "...", "code": "..." }] }
```

Klient powinien obsłużyć zarówno obiekt `error`, jak i tablicę błędów pól.

## Granica automatyki

Transporty automatyczne powstają tylko przy zatwierdzaniu palet/zamówień na dziale, także przez cron działowy.
Operacje magazynowe, w tym zatwierdzanie wag i magazynowy `noPallets`, nie wyzwalają transportu.
Ręczne zlecenie powstaje bezpośrednio z formularza/API i nie korzysta z triggerów.
Przy odbiorze i dostawie backend wysyła też istniejące zdarzenia `pallets_changed` do odpowiednich widoków działowych i magazynowych.
To aktualizuje podgląd; nie uruchamia automatyki.
