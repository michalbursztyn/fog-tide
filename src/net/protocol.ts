// Wersja protokołu lobby i sesji multiplayer. Rośnie przy zmianie wiadomości, której starszy klient
// nie zrozumie; klient z inną wersją prosi gracza o odświeżenie strony.
// 2: rasy graczy (wiadomości 'race' i 'leave', pole race w miejscach lobby).
// 3: pięć społeczności, nowe jednostki, obrzędy i prywatny stan umów.
// 4: władza, ziemie według poziomu i Strażnice (nowy rodzaj miejsca, flaga realm w widoku).
// 5: życie między osadami i strategiczne wozy, rdzenie oraz polecenia zaopatrzenia.
// 6: nowe typy istot (Troll Głazownik i Drzewiec), siedliska oraz węch oswojonych ogarów.
// Starszy klient nie zna tych typów jednostek; musi odświeżyć paczkę przed dołączeniem.
// 7: zakłady osad (polecenie upgradeWork, poziom i rozbudowa budynku, flaga works w widoku).
// 8: hodowla wierzchowców (polecenie herd, kontakt mounts, jednostka herd_drive, wybieg Stajni, flaga mounts).
// 9: kopalnie i żelazo (budowla mine, złoża i pociski łukiem w widoku, postój kopalni, priorytet pracy 'ore',
//    żelazo w zasobach, katapulta, wieża miotająca jako poziom wieży, efekty launch/impact, flaga mines).
// 10: zachowanie katalogu pochodzenia przejętych budowli, dokładny własny bilans jedzenia i jawny koniec świata.
export const PROTOCOL = 10;
