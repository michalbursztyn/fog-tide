import type { BuildingDef } from '../buildings';

/** Własny katalog frakcji; ludzkie budowle nie są tu importowane w czasie gry. */
export const dwarvesBuildings: Record<string, BuildingDef> = {
  "hearth": {
    "id": "hearth",
    "name": "Kamienny Próg",
    "desc": "Serce osady. Mieszkania, magazyn i garnizon.",
    "role": "Serce osady: daje dach pierwszym mieszkańcom, trochę żywności i materiałów oraz broni okolicy.",
    "cost": {},
    "buildTime": 1,
    "workers": 0,
    "hp": 300,
    "buildable": false,
    "housing": 6,
    "vision": 6,
    "claim": 3
  },
  "farm": {
    "id": "farm",
    "name": "Tarasy Uprawne",
    "desc": "Żywność. Najlepsze na nizinach i na mule, który zostawia mgła.",
    "role": "Żywi mieszkańców i wojsko. Nadwyżka jedzenia pozwala osadom rosnąć, niedobór je wyludnia.",
    "placement": "Każde sąsiednie pole dodaje 12% (do trzech). Muł po przypływie podnosi plony.",
    "cost": {
      "mat": 24
    },
    "buildTime": 10,
    "workers": 2,
    "hp": 100,
    "buildable": true,
    "terrain": [
      1,
      2
    ],
    "yield": {
      "res": "food",
      "perWorker": 0.36,
      "terrainMult": {
        "1": 1.5,
        "2": 1
      },
      "silt": 1.2
    }
  },
  "lumber": {
    "id": "lumber",
    "name": "Kamieniołom",
    "desc": "Wydobywa materiały ze skał. Nie wycina lasu.",
    "role": "Zapas materiałów klanu i towar do umów handlowych.",
    "placement": "Im gęstszy las w promieniu 2, tym więcej materiałów. Drwale przerzedzają las, który powoli odrasta.",
    "cost": {
      "mat": 26
    },
    "buildTime": 12,
    "workers": 2,
    "hp": 140,
    "buildable": true,
    "terrain": [
      3,
      4
    ],
    "yield": {
      "res": "mat",
      "perWorker": 0.26,
      "terrainMult": {
        "3": 1,
        "4": 1.25
      }
    },
    "cultureTerrain": {
      "dwarves": {
        "terrain": [
          3,
          4
        ],
        "mult": {
          "3": 0.65,
          "4": 1.1
        },
        "forestIndependent": [
          3,
          4
        ],
        "placement": "Kamieniołom: materiały ze skał, bez wyrębu lasu."
      }
    }
  },
  "huts": {
    "id": "huts",
    "name": "Domostwa Klanu",
    "desc": "+5 miejsc dla mieszkańców. Najwyżej 7 w jednej osadzie.",
    "role": "Więcej miejsc to więcej mieszkańców, a każdy z nich to robotnik, siła garnizonu albo przyszły żołnierz.",
    "placement": "Chata z co najmniej dwiema sąsiednimi Chatami mieści o 1 osobę więcej, a przy Kapliczce jeszcze o 1.",
    "cost": {
      "mat": 28
    },
    "buildTime": 12,
    "workers": 0,
    "hp": 120,
    "buildable": true,
    "perSettlement": 7,
    "housing": 5
  },
  "barracks": {
    "id": "barracks",
    "name": "Strażnica Klanu",
    "desc": "Szkolenie stałej straży Kamiennego Progu.",
    "role": "Szkolenie własnego wojska siedziby.",
    "cost": {
      "mat": 50
    },
    "buildTime": 24,
    "workers": 0,
    "hp": 220,
    "buildable": true,
    "perSettlement": 1,
    "trains": true
  },
  "tower": {
    "id": "tower",
    "name": "Baszta Runiczna",
    "desc": "Widzi daleko, ostrzeliwuje wrogów i poszerza granice. Załoga zajmuje 1 miejsce limitu dowodzenia. Osada utrzyma 3 wieże, Gród 5, Warownia 8, a Twierdza o 3 więcej.",
    "role": "Odstrasza najazdy i poszerza granice, czyli daje miejsce pod kolejne budynki. Każda wieża to załoga, której zabraknie w armii.",
    "placement": "Zamyka swoje pole jak mur, więc może być narożnikiem muru. Na wzgórzach strzela o 1 pole dalej. Gdy zaleje ją mgła, strzela o 1,5 pola bliżej i wolniej, chyba że chroni ją Kotwica.",
    "cost": {
      "mat": 55,
      "ess": 8
    },
    "buildTime": 28,
    "workers": 0,
    "hp": 240,
    "buildable": true,
    "vision": 7,
    "claim": 2,
    "command": 1,
    "perLevel": [
      3,
      5,
      8
    ],
    "fortressBonus": 3,
    "attack": {
      "dmg": 7,
      "range": 4.5,
      "cooldown": 1.2
    },
    "solid": true
  }
};
