// Unternehmensgedächtnis in WebKit. Nur die lokale Attrappe bekommt die Anfrage.
//   python3 tests/pruefserver.py 8788 und python3 tests/goch_fake_worker.py 8787
//   PLAYWRIGHT=/pfad/zum/ordner/mit/node_modules node tests/unternehmen_formular_webkit_test.mjs
import { pruefeFormular } from "./gedaechtnis_formular_webkit.mjs";

await pruefeFormular({ id: "unternehmen", art: "unternehmen", titel: "Unternehmensgedächtnis", organisation: "Musterkanzlei" });
