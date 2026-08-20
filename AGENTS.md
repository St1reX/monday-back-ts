## Zasady Projektu

- Najważniejsze: pisz kod możliwie prosto i czytelnie. Unikaj nadmiarowych warstw, helperów, mapperów i abstrakcji.
- Trzymaj się obecnej infrastruktury projektu. Nie zmieniaj frameworków, stylu katalogów ani wzorców bez jasnego powodu.
- Nie przenoś legacy bałaganu 1:1. Zachowuj funkcjonalność, ale upraszczaj kontrakty i nazewnictwo.
- API ma mieć jeden spójny kontrakt request/response. Nie obsługujemy wielu nazw tego samego pola, chyba że użytkownik wyraźnie zaakceptuje wyjątek.
- Serwisy mogą importować `prisma`, config i lokalne zależności bez dependency drillingu przez wiele warstw.
- Routes tylko rejestrują endpointy. Controllers obsługują HTTP. Services zawierają logikę biznesową.
- Helpery trzymaj lokalnie w module, jeśli są użyte tylko tam. Do `shared` wynoś tylko rzeczy naprawdę globalne, np. HTTP, text/date, auth, db.
- Sockety i broadcasty trzymaj w warstwie socketów. Serwis może tylko wywołać konkretną funkcję rozgłoszenia.
- TypeScript ma służyć prostocie: typuj requesty, response’y i modele domenowe, ale nie twórz skomplikowanych generyków bez potrzeby.
- Nie uruchamiaj aplikacji ani testów, chyba że użytkownik o to poprosi.
- Przy większych zmianach sprawdź martwy kod, zbędne importy i pozostałości po starej implementacji.
- Kod, którego jesteś pewien, że jest nieużywany, usuń.
- Jeśli widzisz decyzję architektonicznie szkodliwą, zatrzymaj się i powiedz o tym przed implementacją.
