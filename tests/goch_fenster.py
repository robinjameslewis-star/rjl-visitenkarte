"""Gemeinsamer Handgriff der Goch-Tests: Seit 22.11.2026 (PR 180) ist das Gespräch am Handy zuerst eine schmale Leiste und wird
überall wieder zur Leiste, sobald „Goch spricht“ oder „Goch hört“ angeht. Die Knöpfe des Fensters liegen dann verborgen.
Wie ein Besucher tippen die Tests zuerst auf eine freie Stelle der Leiste; das holt das Fenster zurück."""
import json

def stelle_js(selector):
    """Punkt auf der Leiste, den man antippen muss, um an `selector` zu kommen; null, wenn der Knopf schon zu sehen ist oder keine Leiste da ist."""
    return """(() => { const e = document.querySelector(%s), g = document.getElementById('goch');
      if (!e || e.getClientRects().length || !g || g.hidden || !g.contains(e) || !/goch-(unterwegs|zeile)/.test(document.documentElement.className)) return null;
      const r = g.getBoundingClientRect();
      for (let y = r.top + 6; y < r.bottom - 4; y += 6) for (let x = r.left + 6; x < r.right - 4; x += 8) {
        const t = document.elementFromPoint(x, y); if (t && g.contains(t) && !t.closest('button, a, textarea, input')) return [x, y]; }
      return null; })()""" % json.dumps(selector)

async def fenster_holen(ev, tippen, pump, selector):
    """Holt das Fenster zurück, wenn `selector` in der Leiste verborgen ist. tippen(x, y): echter Klick des Tests."""
    ort = await ev(stelle_js(selector))
    if ort:
        await tippen(ort[0], ort[1]); await pump(.7)  # Übergang Leiste → Fenster
