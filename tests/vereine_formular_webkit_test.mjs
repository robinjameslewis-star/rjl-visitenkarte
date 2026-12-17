// Vereinsgedächtnis in WebKit. Nur die lokale Attrappe bekommt die Anfrage.
//   python3 tests/pruefserver.py 8788 und python3 tests/goch_fake_worker.py 8787
//   PLAYWRIGHT=/pfad/zum/ordner/mit/node_modules node tests/vereine_formular_webkit_test.mjs
import { pruefeFormular } from "./gedaechtnis_formular_webkit.mjs";

await pruefeFormular({ id: "vereine", art: "verein", titel: "Vereinsgedächtnis", organisation: "Musterverein" });
