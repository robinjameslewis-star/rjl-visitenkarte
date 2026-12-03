// Breite und Höhe von JPEG, PNG und WebP aus dem Dateikopf lesen, ohne Abhängigkeiten (03.12.2026).
// Für blog/bilder/masse.json (tools/blog-seiten-bauen.mjs, tests/blog_test.mjs): width/height der Bilder in den Beiträgen.
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

export function bildmasse(b) {
  if (b[0] === 0x89 && b.toString("latin1", 1, 4) === "PNG") return [b.readUInt32BE(16), b.readUInt32BE(20)];
  if (b.toString("latin1", 0, 4) === "RIFF" && b.toString("latin1", 8, 12) === "WEBP") {
    const art = b.toString("latin1", 12, 16);
    if (art === "VP8X") return [1 + b.readUIntLE(24, 3), 1 + b.readUIntLE(27, 3)];
    if (art === "VP8L") { const n = b.readUInt32LE(21); return [1 + (n & 0x3fff), 1 + ((n >> 14) & 0x3fff)]; }
    if (art === "VP8 ") return [b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff];
  }
  if (b[0] === 0xff && b[1] === 0xd8) {
    for (let i = 2; i + 9 < b.length;) {
      if (b[i] !== 0xff) { i++; continue; }
      const m = b[i + 1];
      if (m >= 0xc0 && m <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(m)) return [b.readUInt16BE(i + 7), b.readUInt16BE(i + 5)];
      i += 2 + b.readUInt16BE(i + 2);
    }
  }
  return null;
}

// Alle Bilder eines Ordners: Name → [Breite, Höhe], nach Namen sortiert
export function ordnerMasse(ordner) {
  const out = {};
  for (const name of readdirSync(ordner).filter(n => /\.(jpe?g|png|webp)$/i.test(n)).sort()) {
    const m = bildmasse(readFileSync(join(ordner, name)));
    if (m) out[name] = m;
  }
  return out;
}
