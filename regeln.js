// Regel-Kurzfassung auf Deutsch (eigene Zusammenfassung für den Spieltisch, keine kopierten Regeltexte).
// Im Zweifel gilt die offizielle XWA-Regelreferenz für 2.0 Legacy.
window.PHASEN = [
  { id: 'plan', n: 'Planungsphase', o: null, d: 'Alle stellen gleichzeitig und verdeckt ihre Manöverräder ein und legen sie neben ihre Schiffe.', t: ['Erst überlegen, wo der Gegner hinfliegt: hohe Initiative bewegt sich zuletzt.', 'Gestresste Schiffe dürfen keine roten Manöver fliegen – also gar nicht erst einstellen.'] },
  { id: 'sys', n: 'Systemphase', o: 'auf', d: 'Nach Initiative aufsteigend handeln alle Schiffe mit „System“-Effekten: Bomben detonieren, Geräte werden ausgelöst, getarnte Schiffe enttarnen, manche Karten erlauben hier Aktionen.', t: ['Viele Schiffe haben hier nichts zu tun – dann einfach weiter.'] },
  { id: 'akt', n: 'Aktivierungsphase', o: 'auf', d: 'Nach Initiative aufsteigend: Rad aufdecken → Manöver fliegen → Stress prüfen (rot +1, blau −1) → eine Aktion durchführen (wenn nicht gestresst).', t: ['Bei gleicher Initiative fängt der erste Spieler an.', 'Überschneidet sich das Schiff am Ende mit einem anderen Schiff, fliegt es nur so weit, bis es berührt, und verliert seine Aktion.', 'Fliegt ein Schiff übers Spielfeld hinaus, ist es geflohen und zählt als zerstört.'] },
  { id: 'kampf', n: 'Kampfphase', o: 'ab', d: 'Nach Initiative absteigend darf jedes Schiff einen Angriff durchführen (Primär- oder Sekundärwaffe).', t: ['Schiffe mit gleicher Initiative greifen „gleichzeitig“ an: Auch wenn eines dabei zerstört wird, darf es noch zurückschießen.', 'Angriff Schritt für Schritt: siehe Abschnitt „Angriff“.'] },
  { id: 'ende', n: 'Endphase', o: null, d: 'Grüne und orange Marker (Fokus, Ausweichen, Berechnen, Verstärken, Belastung, Erschöpfung) werden abgelegt. Ladungen und Macht mit Pfeil laden sich auf. Zielerfassungen bleiben liegen.', t: ['Dann beginnt die nächste Runde mit der Planungsphase.'] },
];

window.REGELN = [
  { id: 'angriff', n: 'Angriff Schritt für Schritt', h: `
<ol>
<li><b>Ziel wählen:</b> Ein gegnerisches Schiff im Feuerwinkel und in Reichweite der Waffe (Primärwaffe meist Reichweite 1–3).</li>
<li><b>Angriffswürfel werfen:</b> So viele rote Würfel wie der Angriffswert. Primärwaffe auf Reichweite 1: <b>+1 Würfel</b> für den Angreifer.</li>
<li><b>Angriffswürfel verändern:</b> Erst der Verteidiger (z. B. Effekte, die Würfel neu werfen lassen), dann der Angreifer (Fokus, Zielerfassung, Berechnen, Macht …).</li>
<li><b>Verteidigungswürfel werfen:</b> So viele grüne Würfel wie die Wendigkeit. Primärwaffe auf Reichweite 3: <b>+1 Würfel</b> für den Verteidiger. Läuft die Schusslinie durch ein Hindernis (verdeckt): <b>+1 Würfel</b>.</li>
<li><b>Verteidigungswürfel verändern:</b> Erst der Angreifer, dann der Verteidiger (Fokus, Ausweichen, Berechnen, Macht …).</li>
<li><b>Ergebnisse vergleichen:</b> Jedes Ausweichen hebt einen Treffer auf – zuerst normale Treffer, danach kritische.</li>
<li><b>Schaden:</b> Übrige Treffer gehen erst auf die Schilde, dann gibt es Schadenskarten: normale Treffer verdeckt, kritische offen.</li>
</ol>
<p class="small mu">Sekundärwaffen (Raketen, Torpedos, Kanonen …) bekommen keine Reichweiten-Boni, außer die Karte sagt etwas anderes.</p>` },
  { id: 'wuerfel', n: 'Würfel', h: `
<p><b>Roter Angriffswürfel (8 Seiten):</b> 3× Treffer, 1× kritischer Treffer, 2× Fokus, 2× leer.</p>
<p><b>Grüner Verteidigungswürfel (8 Seiten):</b> 3× Ausweichen, 2× Fokus, 3× leer.</p>
<p><b>Neu werfen</b> geht pro Würfel nur einmal pro Angriff. <b>Verändern</b> (z. B. Fokus → Treffer) ist kein Neuwurf.</p>` },
  { id: 'bewegung', n: 'Bewegung & Manöver', h: `
<p>Jedes Schiff stellt auf seinem Rad ein Manöver ein: Geschwindigkeit (0–5) und Richtung. Die Schablone wird vorn an die Base gelegt, das Schiff ans Ende gesetzt.</p>
<ul>
<li><b>Farben:</b> <span style="color:#3b82f6">blau</span> = leicht (−1 Stress), weiß = normal, <span style="color:var(--bad)">rot</span> = schwer (+1 Stress). Lila = kostet Macht (bei manchen Schiffen).</li>
<li><b>Geradeaus</b> 1–5, <b>sanfte Kurve</b> 1–3, <b>scharfe Kurve</b> 1–3.</li>
<li><b>Spezialmanöver:</b> Koiogran-Wende (180° am Ende), Segnor-Schleife (sanfte Kurve + 180°), Tallon-Rolle (scharfe Kurve + 90°), Stillstand, Rückwärts.</li>
<li><b>Zusammenstoß:</b> Würde das Schiff ein anderes überlappen, schiebt man es auf der Schablone zurück, bis die Bases sich nur berühren. Es verliert seine Aktion.</li>
<li><b>Hindernis überflogen:</b> Effekt des Hindernisses (siehe unten), meist keine Aktion.</li>
<li><b>Spielfeldrand:</b> Wer darüber hinausfliegt, ist geflohen = zerstört.</li>
</ul>` },
  { id: 'aktionen', n: 'Aktionen', h: 'AKTIONEN' },
  { id: 'marker', n: 'Marker (Token)', h: 'MARKER' },
  { id: 'hindernisse', n: 'Hindernisse', h: `
<ul>
<li><b>Asteroid:</b> Überfliegen oder darauf landen → 1 Angriffswürfel werfen: Treffer = 1 Schaden, kritisch = 1 kritischer Schaden. Keine Aktion. Auf einem Asteroiden darf man nicht angreifen.</li>
<li><b>Trümmerwolke:</b> Überfliegen → 1 Stress, dann würfeln: kritisch = 1 kritischer Schaden. Keine Aktion, aber angreifen ist erlaubt.</li>
<li><b>Gaswolke:</b> Blockiert Sicht und Schusslinie (verdeckt). Wer hindurchfliegt, würfelt – der genaue Effekt steht in der Regelreferenz deiner Version.</li>
<li><b>Verdeckt:</b> Geht eine Schusslinie durch ein Hindernis, würfelt der Verteidiger 1 Würfel mehr.</li>
</ul>
<p class="small mu">Aufbau: Hindernisse werden abwechselnd gelegt, mit Abstand zu den Spielfeldrändern und zueinander. Der Generator-Reiter macht dir einen Vorschlag.</p>` },
  { id: 'geraete', n: 'Bomben, Minen & Fernsteuerungen', h: 'GERAETE' },
  { id: 'schaden', n: 'Schaden & Zerstörung', h: `
<ul>
<li>Schaden trifft zuerst die <b>Schilde</b> (blaue Marker), danach gibt es <b>Schadenskarten</b>.</li>
<li>Normaler Treffer → Schadenskarte <b>verdeckt</b> (zählt nur 1 Schaden). Kritischer Treffer → Karte <b>offen</b> mit Effekt (z. B. Pilot verletzt, Triebwerk beschädigt).</li>
<li>Hat ein Schiff so viele Schadenskarten wie Hüllenpunkte, ist es <b>zerstört</b> – bei gleicher Initiative erst nach der Kampfphase dieses Initiativschritts.</li>
<li>Manche offenen Karten kann man mit einer Aktion umdrehen (reparieren).</li>
</ul>` },
  { id: 'aufbau', n: 'Spielaufbau', h: `
<ol>
<li>Spielfeld 91,4 × 91,4 cm (3 × 3 Fuß). Staffeln gleich viele Punkte (z. B. 200).</li>
<li>Erster Spieler bestimmen (z. B. wer weniger Punkte ausgegeben hat, sonst würfeln).</li>
<li>Hindernisse abwechselnd platzieren.</li>
<li>Schiffe nach Initiative aufsteigend abwechselnd aufstellen, in Reichweite 1 der eigenen Kante.</li>
<li>Schilde, Ladungen und Macht auf die Karten legen. Los geht's mit Runde 1.</li>
</ol>` },
  { id: 'ende', n: 'Spielende & Sieg', h: `
<ul>
<li>Das Spiel endet, wenn eine Seite keine Schiffe mehr hat – oder nach einer vereinbarten Rundenzahl bzw. Zeit.</li>
<li>Sieger ist, wer mehr Punkte an gegnerischen Schiffen zerstört hat.</li>
<li>Bei Turnieren gelten Zeitlimit und Sonderregeln (z. B. halbe Punkte für stark beschädigte Schiffe) – siehe offizielle XWA-Turnierregeln.</li>
</ul>` },
  { id: 'material', n: 'Spielmaterial', h: `
<ul>
<li><b>Manöverrad</b> je Schiff – verdeckt einstellen.</li>
<li><b>Manöverschablonen:</b> Geradeaus 1–5, sanfte Kurve 1–3, scharfe Kurve 1–3.</li>
<li><b>Reichweitenlineal</b> mit Bändern 0–1, 1–2, 2–3 (je 10 cm).</li>
<li><b>Würfel:</b> rote Angriffs- und grüne Verteidigungswürfel.</li>
<li><b>Bases:</b> klein (40 mm), mittel (60 mm), groß (80 mm); riesige Schiffe auf eigenen Bases. Die Base zeigt Feuerwinkel und Bullseye.</li>
<li><b>Karten:</b> Piloten, Aufwertungen, Schiffskarten, Schadenskarten (Schadensstapel), Zustandskarten.</li>
<li><b>Marker:</b> Fokus, Ausweichen, Stress, Zielerfassung (mit Nummern), Schilde, Ladungen, Macht, Ionen, Störung, Traktor, Belastung, Erschöpfung, Entwaffnet, Tarnung, Berechnen, Verstärken, Initiative-Marker, Ziel-/Missionsmarker.</li>
<li><b>Hindernisse:</b> Asteroiden, Trümmerwolken, Gaswolken.</li>
<li><b>Geräte:</b> Bomben-, Minen- und Fernsteuerungsmarker mit eigenen Schablonen.</li>
</ul>` },
  { id: 'zustaende', n: 'Zustandskarten', h: 'ZUSTAENDE' },
];

// Marker: f = Farbe, s = Kurzzeichen, n = Name, k = Glossar-Schlüssel
window.MARKER = [
  { g: 'Grün – verfallen in der Endphase', l: [
    { f: '#16a34a', s: '◉', n: 'Fokus', k: 'Focus' }, { f: '#16a34a', s: '↯', n: 'Ausweichen', k: 'Evade' },
    { f: '#16a34a', s: '∑', n: 'Berechnen', k: 'Calculate' }, { f: '#16a34a', s: '▣', n: 'Verstärken', k: 'Reinforce' }] },
  { g: 'Orange – wirken einmal, dann weg', l: [
    { f: '#ea580c', s: '▽', n: 'Belastung', k: 'strain' }, { f: '#ea580c', s: '△', n: 'Erschöpfung', k: 'deplete' }] },
  { g: 'Rot – negative Marker', l: [
    { f: '#dc2626', s: '!', n: 'Stress', k: 'stress' }, { f: '#dc2626', s: 'ϟ', n: 'Ionen', k: 'ion' },
    { f: '#dc2626', s: '≋', n: 'Störung', k: 'jam' }, { f: '#dc2626', s: '⊕', n: 'Traktor', k: 'tractor' },
    { f: '#dc2626', s: '⊘', n: 'Entwaffnet', k: 'disarm' }, { f: '#dc2626', s: '◎', n: 'Zielerfassung', k: 'Lock' }] },
  { g: 'Andere', l: [
    { f: '#2563eb', s: '◆', n: 'Schild', k: 'shield' }, { f: '#ca8a04', s: '●', n: 'Ladung', k: 'Charge' },
    { f: '#7c3aed', s: '✦', n: 'Macht', k: 'Force' }, { f: '#475569', s: '◌', n: 'Tarnung', k: 'Cloak' }] },
];
