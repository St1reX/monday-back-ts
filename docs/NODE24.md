# Monday na Node.js 24 LTS

Audyt z 28.12.2026 obejmuje gałąź `modernization/node24` w obu repozytoriach. Punktem odniesienia są `f61a123` w API i `a08bab6` w UI. Weryfikacja odbyła się na Windows, Node.js 24.22.3 i npm 11.9.0. Obie aplikacje wymagają Node 24.15.0 lub nowszego w linii 24.x ze względu na wymagania narzędzi frontendowych.

**Decyzja przed wdrożeniem**. Build i testy opisane poniżej przeszły. Przed przełączeniem ruchu trzeba zweryfikować scenariusze z danymi na stagingu. Nie wykonano migracji, wdrożenia ani operacji na produkcyjnej bazie. Schemat Prisma i historia migracji pozostały bez zmian.

## Audyt npm

| Aplikacja | Moment | Critical | High | Moderate | Low | Razem |
|---|---|---:|---:|---:|---:|---:|
| Backend | przed | 1 | 9 | 5 | 0 | 15 |
| Backend | po | 0 | 0 | 0 | 0 | 0 |
| Frontend | przed | 3 | 11 | 3 | 1 | 18 |
| Frontend | po | 0 | 0 | 0 | 1 | 1 |

Liczby pochodzą z pełnego `npm audit` i uwzględniają pakiety zależne od podatnych bibliotek. Wynik końcowy dla `--omit=dev` był taki sam. Audyt nie gwarantuje wykrycia luk w kodzie osadzonym w gotowych paczkach ani w zależnościach spoza rejestru.

- Pozostaje [CVE-2025-15056 w Quill 2.0.3](https://github.com/advisories/GHSA-v3m3-f69x-jf25). PrimeVue Editor korzysta z eksportu HTML. Monday filtruje treść ogłoszeń przez DOMPurify przed zapisem i przy wyświetlaniu. Sprawdzono usuwanie niedozwolonych elementów i zachowanie formatowania w symulowanym DOM. Nie jest to pełne usunięcie podatności. npm proponuje cofnięcie do 2.0.2. Pozostawiono najnowszą stabilną wersję do czasu wydania poprawki. Po aktualizacji powtórzyć test edycji, wklejania i podglądu ogłoszeń.
- SheetJS 0.20.3 pochodzi z [oficjalnego CDN](https://docs.sheetjs.com/docs/getting-started/installation/nodejs/). Oba pliki blokady zawierają tę samą sumę SHA-512. Zachowano XLS i XLSX, w tym polskie znaki i liczby.
- Kalendarz 2.1.3 zawierał wbudowany DOMPurify 2.3.8. Vite zastępuje go prywatną instancją 3.5.2, aby hooki kalendarza nie zmieniały filtrowania ogłoszeń. Wyłączono prebundling tego modułu w trybie dev. Zmiana struktury modułu ESM wymaga przeglądu transformacji w `vite.config.ts`. Osobny override aktualizuje `isomorphic-dompurify`. Przy kolejnej wersji kalendarza sprawdzić, czy można usunąć oba obejścia.
- Po stronie API ograniczone do konkretnych rodziców `overrides` aktualizują `effect` dla konfiguracji Prisma, `mysql2` dla CLI i `minimatch` dla readdir-glob. Po publikacji zgodnych wersji nadrzędnych należy sprawdzić możliwość usunięcia nadpisań. Nie używano `npm audit fix --force`.
- npm oznacza pośrednie `tui-date-picker`, `tui-time-picker` i `lodash.isequal` jako przestarzałe. Wymiana kalendarza lub edytora wymaga osobnego sprawdzenia wyglądu i zachowania UI.

## Zmiany wpływające na utrzymanie

- [Express 5](https://expressjs.com/en/guide/migrating-5.html) zmienia parser parametrów i obsługę pustego body. Zachowano rozszerzony parser query i pusty obiekt dla żądań bez sparsowanego body. Ścieżki zagnieżdżonych routerów są zapisywane podczas montowania, dzięki czemu logi zawierają m.in. `/warehouse/orders/:id/packages`. Katalog dokumentów wynika ze schematu identyfikatora zamówienia.
- Socket.IO 4.8.4 po obu stronach zachowuje `/socket.io/`, sesje i zdarzenia. Przy zatrzymaniu procesu Socket.IO zamyka transporty i przypięty serwer HTTP. Wcześniejsze oczekiwanie na sam serwer HTTP blokowało sprzątanie przy aktywnych połączeniach.
- Redis 6.4.0 to wersja klienta npm. Testowano serwer Redis 7 i connect-redis 11. Zachowano cookie `monday.sid`, prefiks `monday:sess:` i TTL 86400 sekund. Klient używa `close()`. Prometheus korzysta z następcy prom-client, `@prometheus-io/client`. Pozostawiono rejestr, histogram, etykiety, przedziały i rotację logów Winston.
- Prisma CLI, klient i adapter pg pozostają na 7.10.1. Rejestr udostępniał CLI 8.0.1 bez odpowiadających mu wydań klienta i adaptera. Nie mieszano głównych wersji. Build generuje klienta i wymaga `DATABASE_URL` do odczytu konfiguracji. Generowanie nie stosuje migracji.
- Backend używa TypeScript 7.1.2, ES2024, NodeNext i typów Node 24. Nie emituje deklaracji ani nowych plików po błędach typów. `tsx watch` zastąpił nodemon. Frontend używa TypeScript 6.0.3, ponieważ vue-tsc 3.4.5 na TS 7.1.2 kończył się `ERR_PACKAGE_PATH_NOT_EXPORTED` dla `typescript/lib/tsc`.
- Helmet 9 zaostrza walidację konfiguracji. [Nodemailer 11](https://nodemailer.com/guides/upgrading-to-v11) odrzuca błędne adresy. Sprawdzić adres nadawcy, listę odbiorców i testową wysyłkę SMTP. Po aktualizacji dotenv potwierdzić wartości środowiska usługi bez wypisywania sekretów.
- Usunięto nieużywane zależności i fragmenty UI bez powiązania z szablonami. Zachowano referencje wykresów i menu używane przez Vue, metodę klienta API usuwania zdjęcia oraz parametry serwisów zamówień i paczek. Przed ewentualnym skróceniem sygnatur sprawdzić wywołania, uprawnienia i wykorzystanie identyfikatora nadawcy.

## Zakres weryfikacji

| Obszar | Wynik |
|---|---|
| Instalacja | `npm ci` obu aplikacji, kontrola drzewa npm i diffów. Po usunięciu nieużywanego Three.js dodatkowo `npm ci --dry-run` i ponowny build UI. |
| Backend | `prisma validate`, generowanie klienta, build, oba typechecki, `node --check dist/index.js` i 619 testów Vitest w 21 plikach. |
| Frontend | `npm run type-check -- --force` i `npm run build`. Brak skryptu testowego i plików testów. Dodatkowe próby w jsdom objęły filtrowanie HTML i dodanie zdarzenia kalendarza. W obu projektach sprawdzono zapis i odczyt XLS oraz XLSX. |
| Start API | `npm start` z produkcyjnym trybem i testowymi ustawieniami na localhost. PostgreSQL 16 przez Prisma zwrócił wynik `SELECT 1`. Redis przeszedł zapis, odczyt i usunięcie sesji. OpenAPI zwróciło 200, anonimowe `/auth/me` 401, a `/metrics` 200 z metrykami procesu i histogramem HTTP. |
| Socket.IO | Anonimowy WebSocket i polling odrzucone. Dwie instancje klienta z podpisaną sesją Redis potwierdziły obecność i pomijanie nadawcy w pięciu testowych pokojach. Odczyt wersji uprawnień użytkownika z Prisma był zastąpiony wynikiem testowym. Po SIGTERM zamknięto Redis przy podłączonych klientach. |
| Ograniczenia | Pusta baza nie zawierała tabel dla crona braków, zrzutu danych i domykania zamówień. Nie sprawdzono procesów biznesowych na danych, usług zewnętrznych, rzeczywistego logowania ani wyglądu w przeglądarce. Vite zgłasza duże paczki mapy, ECharts i głównego modułu oraz mieszane importy routera i auth store. |

## Wdrożenie na serwerze

Poniższy przykład zakłada Linux, istniejący reverse proxy, usługę systemd i katalogi wydań. Nazwy usługi i ścieżki są przykładowe. Jeśli serwer ma własny mechanizm przełączania wydań, zachować go. Nie uruchamiać drugiej instancji API obok aktywnej, ponieważ proces uruchamia też zadania cykliczne i worker PWP.

### 1. Przygotowanie

1. Zapisać obecne identyfikatory rewizji, ścieżki aktywnych wydań, wersję Node usługi i konfigurację proxy. Potwierdzić dostępność aktualnej kopii bazy i plików. Zachować obecne sekrety, certyfikaty i dane Redis.
2. Dostarczyć obie zatwierdzone rewizje do nowych pustych katalogów. Nie kopiować `node_modules` ani `dist` z Windows. Budować na docelowej platformie z Git, npm 11 i aktualną poprawką Node 24 LTS. Instalator musi mieć dostęp do npm, CDN SheetJS, silników Prisma i GitHub dla `waiting-games` przypiętego w lockfile. Nie obniżać kontroli TLS.
3. Przygotować środowisko testowe z odseparowanym PostgreSQL zgodnym ze schematem, osobnym Redis i atrapami integracji. Nie używać produkcyjnych danych dostępowych do testów. W produkcji zachować `.env` według `.env.example` i `src/config/env.ts`, w tym `SESSION_SECRET`, `COOKIE_DOMAIN`, adresy baz, SMTP i integracji. Nie nadpisywać istniejącego pliku przykładem.
4. Upewnić się, że usługa uruchamia Node 24 również poza powłoką użytkownika. Przy nvm polecenia `nvm install` i `nvm use` w katalogu repozytorium odczytują `.nvmrc`. Dla systemd sprawdzić ścieżki `ExecStart`, `WorkingDirectory` i PATH.

### 2. Budowanie nowego wydania

Przykład uruchomić jako użytkownik aplikacji w powłoce Bash. Katalog `release` ma zawierać oba repozytoria. Na etapie testów zapewnić wydzielone zmienne środowiskowe API. Wartości Vite mają być docelowe dla budowanego UI.

```bash
set -euo pipefail
release=/srv/monday/releases/20261228-node24
cd "$release/monday-back-ts"
node -v
npm -v
npm ci --include=dev
npm audit --audit-level=high
npm exec -- prisma validate
npm run build
npm run type-check
npm run test:type-check
npm test
node --check dist/index.js
test -r docs/openapi.yaml
test -r certs/optima-bridge.pem
test -d dist/modules/email/templates
test -d dist/modules/email/assets

cd "$release/monday-front-vue"
npm ci --include=dev
npm audit --audit-level=high
export VITE_ENVIRONMENT=production
npm run type-check -- --force
npm run build
test -s dist/index.html
```

- Zachować wygenerowanego klienta w `node_modules/.prisma`. Nie wykonywać kolejnego `npm ci` po zbudowaniu API. Nie uruchamiać `prisma:full`, `prisma:migrate`, `db push` ani seedów w ramach tej aktualizacji.
- Przygotować trwałe katalogi uploadów, `logs` i `backups` oraz uprawnienia usługi. Jeśli obecnie są wewnątrz wydania, podłączyć je do nowego wydania przed startem. Zachować `docs/openapi.yaml` i `certs/optima-bridge.pem` obok `dist`. Samo skopiowanie `dist` API nie wystarczy.
- UI publikuje się jako statyczny katalog `dist`. Nie wymaga `npm start`. `vite preview` służy wyłącznie do podglądu. Przed buildem sprawdzić `VITE_API_BASE_URL`, który ma pierwszeństwo przed `VITE_PROD_API_URL`, oraz `VITE_PROD_SOCKET_URL`. Zmiana tych wartości wymaga ponownego buildu. Wartości `VITE_*` są publiczne.
- Dla wspólnej domeny proxy powinno usuwać prefiks `/api/` przed wysłaniem żądania do API. Zachować osobne przekierowanie `/socket.io/` z obsługą HTTP/1.1, Upgrade, Connection i pollingu, timeout odczytu powyżej 85 s, np. 120 s. Zachować HTTPS, Host, X-Forwarded-Proto, X-Forwarded-For, obsługę `/uploads/` i fallback SPA do `index.html`. API ufa jednemu proxy. Sprawdzić dozwolony origin w `src/config/cors.ts`. Metryki udostępniać monitoringowi zgodnie z obecnymi regułami dostępu.

### 3. Próba i przełączenie

Na stagingu uruchomić `NODE_ENV=production npm start` w katalogu backendu z testową konfiguracją. Potwierdzić logowanie po HTTPS, utrzymanie sesji po odświeżeniu i ponowne połączenie po restarcie. W dwóch oknach sprawdzić wiadomości czatu, ogłoszenia z linkiem i listą, aktualizację ticketu, przypisania i archiwizację braków, import XLS/XLSX, upload, scalanie i eksport zamówienia hurtowego. Oczekiwany jest jeden komunikat u odbiorcy bez powtórki u autora. Sprawdzić pracę crona, PWP, wysyłkę do testowej skrzynki i dashboardy Prometheus. Porównać widoki z poprzednim wydaniem. Przy błędach przerwać przełączenie.

Jeżeli `/srv/monday/current` jest istniejącym symlinkiem do wydania, usługa startuje z `current/monday-back-ts`, a proxy serwuje `current/monday-front-vue/dist`, można użyć poniższego przykładu w oknie serwisowym. Przed zatrzymaniem potwierdzić nazwy i zapisać wartość `previous` również poza powłoką. W innym układzie użyć procedury serwera.

```bash
cd /srv/monday
test -L current
previous=$(readlink -f current)
printf '%s\n' "$previous"
test -d "$previous"
test -f "$release/monday-back-ts/dist/index.js"
test -f "$release/monday-front-vue/dist/index.html"
ln -s "$release" current.node24-next
sudo systemctl stop monday-api
mv -Tf current.node24-next current
sudo systemctl start monday-api
sudo systemctl is-active monday-api
sudo journalctl -u monday-api -n 80 --no-pager
```

Po starcie sprawdzić lokalnie ustawiając `PROD_API_PORT` na rzeczywisty port procesu. Nie eksportować całego pliku z sekretami do konsoli.

```bash
base="http://127.0.0.1:${PROD_API_PORT:?ustaw port API}"
curl -fsS "$base/docs/openapi.json" -o /dev/null
test "$(curl -sS -o /dev/null -w '%{http_code}' "$base/auth/me")" = 401
curl -fsS "$base/metrics" | grep -E '^http_request_duration_seconds_count|^process_cpu_user_seconds_total'
curl -fsS "$base/socket.io/?EIO=4&transport=polling"
```

Potwierdzić aktywność jednego workera i zadań cyklicznych, brak nowych błędów Prisma, Redis, SMTP i 5xx, dostępność plików oraz odbiór metryk przez Prometheus. Zweryfikować status 101 WebSocket przez publiczny adres HTTPS i ładowanie zasobów UI. Nie usuwać poprzedniego wydania przed zakończeniem obserwacji.

### 4. Wycofanie

W razie utraty sesji, zdublowanych zdarzeń, wzrostu 5xx lub awarii integracji zatrzymać nowe API i przywrócić razem poprzednie UI, backend, konfigurację i wersję Node usługi. Dla układu powyżej użyć zapisanej ścieżki `previous`.

```bash
cd /srv/monday
test -d "${previous:?ustaw poprzedni katalog wydania}"
ln -s "$previous" current.node24-rollback
sudo systemctl stop monday-api
mv -Tf current.node24-rollback current
sudo systemctl start monday-api
sudo systemctl is-active monday-api
```

Powtórzyć kontrole HTTP, sesji, logów i metryk. Ta aktualizacja nie wymaga cofania schematu ani czyszczenia Redis.

## Zmiany wersji bezpośrednich

Porównanie wersji rozwiązanych w plikach blokady względem bazowych commitów. Znak „—” oznacza brak bezpośredniej zależności. Niektóre pakiety nadal występują pośrednio.


### monday-back-ts

| Pakiet | Przed | Po |
|---|---|---|
| @prometheus-io/client | — | 0.16.1 |
| @types/express | 4.17.25 | 5.0.6 |
| @types/node | 26.6.5 | 24.19.5 |
| connect-redis | 10.0.0 | 11.0.0 |
| dotenv | 16.6.1 | 18.0.10 |
| express | 4.22.3 | 5.3.0 |
| express-prom-bundle | 8.0.0 | — |
| express-rate-limit | 8.7.1 | 8.7.6 |
| helmet | 8.3.0 | 9.0.0 |
| mysql2 | 3.24.6 | 3.27.0 |
| nodemailer | 10.2.1 | 11.4.1 |
| nodemon | 3.1.14 | — |
| prom-client | 15.1.3 | — |
| redis | 6.3.0 | 6.4.0 |
| soap | 1.14.0 | 1.15.0 |
| tsx | 4.23.15 | 4.23.16 |
| typescript | 7.0.2 | 7.1.2 |
| xlsx | 0.18.5 | 0.20.3 |

### monday-front-vue

| Pakiet | Przed | Po |
|---|---|---|
| @lucide/vue | 1.34.0 | 1.96.0 |
| @primeuix/themes | 3.0.0 | 3.1.1 |
| @primevue/forms | 5.0.1 | 5.0.6 |
| @tanstack/vue-virtual | 3.13.52 | 3.14.4 |
| @tsconfig/node24 | 24.0.5 | 24.0.6 |
| @types/node | 24.13.3 | 24.19.5 |
| @types/three | 0.186.0 | — |
| @vitejs/plugin-vue | 6.0.8 | 6.1.2 |
| axios | 1.20.0 | 1.23.0 |
| dompurify | 3.4.15 | 3.5.2 |
| driver.js | 1.9.0 | 1.14.0 |
| framer-motion | 13.1.1 | — |
| maplibre-gl | 6.11.1 | 6.23.1 |
| moment | 2.30.1 | 2.31.0 |
| motion-v | 2.4.0 | 2.15.0 |
| npm-run-all2 | 9.0.3 | 9.1.0 |
| pinia | 4.0.3 | 4.1.1 |
| prettier | 3.9.5 | 3.10.3 |
| primevue | 5.0.1 | 5.0.6 |
| socket.io-client | 4.8.3 | 4.8.4 |
| three | 0.186.1 | — |
| vite | 8.2.2 | 8.4.6 |
| vue | 3.5.42 | 3.5.48 |
| vue-router | 5.2.0 | 5.7.7 |
| vue-tsc | 3.3.11 | 3.4.5 |
| xlsx | 0.18.5 | 0.20.3 |
| zod | 4.4.3 | 4.6.7 |
