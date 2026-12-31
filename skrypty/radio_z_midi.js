// Robi z plików MIDI utwory do Tadzio Radio: dzwieki/radio/<nazwa>.mp3 i listę dzwieki/radio/lista.js.
// Brzmienia: bank Windows (C:/Windows/System32/drivers/gm.dls). Potrzebne: Node i ffmpeg.
//
//   node skrypty/radio_z_midi.js "C:\ścieżka\do\folderu z MIDI"
//
// Nazwa pliku MIDI: "Wykonawca - Tytuł.mid". Ponowne uruchomienie dopisuje nowe utwory,
// a te, które już mają MP3, zostawia (chcesz zrobić od nowa: skasuj plik MP3).
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');

const zrodlo = process.argv[2];
if (!zrodlo) { console.error('Podaj folder z plikami MIDI.'); process.exit(1); }
const cel = path.join(__dirname, '..', 'dzwieki', 'radio');
const plikListy = path.join(cel, 'lista.js');
const SR = 44100;

/* ---------- odczyt MIDI ---------- */
function czytajMidi(plik) {
  const d = fs.readFileSync(plik);
  let p = d.indexOf('MThd');
  if (p < 0) throw new Error('to nie jest MIDI');
  const ntr = d.readUInt16BE(p + 10), div = d.readUInt16BE(p + 12);
  if (div & 0x8000) throw new Error('nieobsługiwany format czasu (SMPTE)');
  p += 14;
  const ev = [];
  for (let tr = 0; tr < ntr && p + 8 <= d.length; tr++) {
    while (p + 8 <= d.length && d.toString('latin1', p, p + 4) !== 'MTrk') p += 8 + d.readUInt32BE(p + 4);
    if (p + 8 > d.length) break;
    let q = p + 8, t = 0, rs = 0;
    const end = Math.min(d.length, q + d.readUInt32BE(p + 4));
    p = end;
    const vl = () => { let v = 0, b; do { b = d[q++]; v = v * 128 + (b & 127); } while (b & 128); return v; };
    while (q < end) {
      t += vl();
      let b = d[q];
      if (b & 128) q++; else b = rs;
      if (b === 0xFF) { const typ = d[q++], n = vl(); if (typ === 0x51) ev.push({ t, tempo: d.readUIntBE(q, 3) }); q += n; }
      else if (b === 0xF0 || b === 0xF7) { const n = vl(); q += n; }
      else {
        rs = b;
        const h = b & 0xF0, ch = b & 15, a = d[q++];
        const v = h === 0xC0 || h === 0xD0 ? 0 : d[q++];
        ev.push({ t, h, ch, a, v, nr: ev.length });
      }
    }
  }
  // wszystkie ślady razem, po kolei; w tym samym momencie: najpierw ustawienia i wyłączenia, potem nowe nuty
  const waga = e => e.tempo ? 0 : e.h === 0x80 || (e.h === 0x90 && !e.v) ? 1 : e.h === 0x90 ? 3 : 2;
  ev.sort((a, b) => a.t - b.t || waga(a) - waga(b) || a.nr - b.nr);
  return { div, ev };
}

// Zamienia zdarzenia na nuty z czasem w sekundach i na przebiegi głośności i podciągania na kanałach.
function rozpisz({ div, ev }) {
  const kan = Array.from({ length: 16 }, () => ({ prog: 0, vol: 100, expr: 127, pan: 64, bend: 0, zakres: 2, rpn: [127, 127], pedal: false, trzymane: [], gra: new Map(), glos: [[0, 1]], podc: [[0, 0]] }));
  const nuty = [];
  let sek = 0, tik = 0, tempo = 500000;
  const zamknij = (n, t) => { n.e = Math.max(t, n.t + .03); };
  for (const e of ev) {
    sek += (e.t - tik) * tempo / 1e6 / div; tik = e.t;
    if (e.tempo) { tempo = e.tempo; continue; }
    const k = kan[e.ch];
    const glosnosc = () => k.glos.push([sek, (k.vol / 127) ** 2 * (k.expr / 127) ** 2 / (100 / 127) ** 2]);
    if (e.h === 0x90 && e.v > 0) {
      const n = { t: sek, e: null, n: e.a, v: e.v, ch: e.ch, prog: k.prog, pan: k.pan, drum: e.ch === 9 };
      nuty.push(n);
      if (!k.gra.has(e.a)) k.gra.set(e.a, []);
      k.gra.get(e.a).push(n);
    } else if (e.h === 0x80 || e.h === 0x90) {
      const n = k.gra.get(e.a)?.shift();
      if (n) { if (k.pedal) k.trzymane.push(n); else zamknij(n, sek); }
    } else if (e.h === 0xC0) k.prog = e.a;
    else if (e.h === 0xE0) k.podc.push([sek, ((e.v << 7 | e.a) - 8192) / 8192 * k.zakres * 100]);
    else if (e.h === 0xB0) {
      if (e.a === 7) { k.vol = e.v; glosnosc(); }
      else if (e.a === 11) { k.expr = e.v; glosnosc(); }
      else if (e.a === 10) k.pan = e.v;
      else if (e.a === 101) k.rpn[0] = e.v;
      else if (e.a === 100) k.rpn[1] = e.v;
      else if (e.a === 6 && k.rpn[0] === 0 && k.rpn[1] === 0) k.zakres = e.v;
      else if (e.a === 64) {
        k.pedal = e.v >= 64;
        if (!k.pedal) { k.trzymane.forEach(n => zamknij(n, sek)); k.trzymane = []; }
      }
    }
  }
  nuty.forEach(n => { if (n.e === null) zamknij(n, Math.min(sek, n.t + 4)); });
  if (!nuty.length) throw new Error('brak nut');
  // ucina ciszę z początku i z końca
  const od = Math.max(0, nuty.reduce((m, n) => Math.min(m, n.t), 1e9) - .15);
  const doKonca = nuty.reduce((m, n) => Math.max(m, n.drum ? n.t + .8 : n.e), 0);
  nuty.forEach(n => { n.t -= od; n.e -= od; });
  kan.forEach(k => { k.glos.forEach(x => x[0] -= od); k.podc.forEach(x => x[0] -= od); });
  return { nuty, kan, len: doKonca - od + 1.5 };
}

const wartosc = (przebieg, t) => { // ostatnia wartość ustawiona do chwili t
  let lo = 0, hi = przebieg.length;
  while (lo < hi) { const m = (lo + hi) >> 1; if (przebieg[m][0] <= t) lo = m + 1; else hi = m; }
  return przebieg[Math.max(0, lo - 1)][1];
};

/* ---------- bank brzmień gm.dls ---------- */
const d = fs.readFileSync('C:/Windows/System32/drivers/gm.dls');
function walk(a, b) { const o = []; while (a + 8 <= b) { const id = d.toString('latin1', a, a + 4), n = d.readUInt32LE(a + 4); const c = { id, s: a + 8, e: a + 8 + n }; if (id === 'LIST' || id === 'RIFF') { c.type = d.toString('latin1', a + 8, a + 12); c.kids = walk(a + 12, a + 8 + n); } o.push(c); a += 8 + n + (n & 1); } return o; }
const root = walk(0, d.length)[0];
const get = (c, id) => c.kids.find(k => k.id === id), list = (c, t) => c.kids.find(k => k.type === t);
const wsmp = c => { const s = c.s, o = { unity: d.readUInt16LE(s + 4), fine: d.readInt16LE(s + 6), gain: d.readInt32LE(s + 8) / 655360, loop: null }; if (d.readUInt32LE(s + 16)) { const L = s + d.readUInt32LE(s); o.loop = [d.readUInt32LE(L + 8), d.readUInt32LE(L + 12)]; } return o; };
const wvpl = list(root, 'wvpl'), ptbl = get(root, 'ptbl');
const offs = []; for (let i = 0; i < d.readUInt32LE(ptbl.s + 4); i++) offs.push(d.readUInt32LE(ptbl.s + 8 + 4 * i));
const waveAt = new Map(wvpl.kids.map(k => [k.s - 8 - (wvpl.s + 4), k]));
const cache = new Map();
function wave(i) {
  if (cache.has(i)) return cache.get(i);
  const w = waveAt.get(offs[i]), f = get(w, 'fmt '), da = get(w, 'data');
  const rate = d.readUInt32LE(f.s + 4), bits = d.readUInt16LE(f.s + 14), n = (da.e - da.s) / (bits / 8), x = new Float32Array(n);
  for (let j = 0; j < n; j++) x[j] = bits === 16 ? d.readInt16LE(da.s + 2 * j) / 32768 : (d[da.s + j] - 128) / 128;
  const ws = get(w, 'wsmp'), o = { x, rate, ws: ws ? wsmp(ws) : null };
  cache.set(i, o); return o;
}
function art(c) { const o = {}; const l = c && list(c, 'lart'); if (!l) return o; const a = get(l, 'art1'); let p = a.s + d.readUInt32LE(a.s); for (let i = 0; i < d.readUInt32LE(a.s + 4); i++, p += 12) { const src = d.readUInt16LE(p), ctl = d.readUInt16LE(p + 2), dst = d.readUInt16LE(p + 4), sc = d.readInt32LE(p + 8); if (!ctl) o[src + ':' + dst] = sc; } return o; }
const insts = list(root, 'lins').kids.map(ins => {
  const h = get(ins, 'insh'), bank = d.readUInt32LE(h.s + 4), prog = d.readUInt32LE(h.s + 8), glob = art(ins);
  const regions = list(ins, 'lrgn').kids.map(r => { const rh = get(r, 'rgnh'), wl = get(r, 'wlnk'), ws = get(r, 'wsmp'); return { lo: d.readUInt16LE(rh.s), hi: d.readUInt16LE(rh.s + 2), group: d.readUInt16LE(rh.s + 10), wi: d.readUInt32LE(wl.s + 8), ws: ws ? wsmp(ws) : null, art: { ...glob, ...art(r) } }; });
  return { drum: !!(bank >>> 31), bank: bank & 0x7fffffff, prog, regions };
});
const find = (drum, prog) => insts.find(i => i.drum === drum && i.prog === prog && i.bank === 0);
const tc = (v, def) => v === undefined ? def : v === -2147483648 ? 0 : Math.pow(2, v / 65536 / 1200);

/* ---------- synteza ---------- */
function graj({ nuty, kan, len }) {
  const LEN = Math.ceil(len * SR), L = new Float32Array(LEN), R = new Float32Array(LEN);
  nuty.sort((a, b) => a.t - b.t);
  // cięcia: ta sama nuta na kanale albo ta sama grupa w perkusji
  const meta = nuty.map(n => ({ n, r: find(n.drum, n.drum ? 0 : n.prog)?.regions.find(r => n.n >= r.lo && n.n <= r.hi) }));
  const last = new Map();
  for (const m of meta) { if (!m.r) continue; const k = m.n.drum ? (m.r.group ? 'g' + m.r.group : 'd' + m.n.n) : m.n.ch + ':' + m.n.n; const p = last.get(k); if (p) p.cutAt = m.n.t; last.set(k, m); }
  for (const m of meta) {
    const { n, r } = m;
    if (!r) continue;
    const w = wave(r.wi), ws = r.ws || w.ws, a = r.art, x = w.x, k = kan[n.ch];
    const att = tc(a['0:518'], 0), dec = tc(a['0:519'], 0), rel = Math.max(.012, tc(a['0:521'], 0)), sus = a['0:522'] === undefined ? 1 : a['0:522'] / 65536 / 1000;
    const susDb = -96 * (1 - sus);
    const gain = Math.pow(n.v / 127, 2) * Math.pow(10, (ws ? ws.gain : 0) / 20);
    const dpan = a['0:4'] !== undefined ? a['0:4'] / 65536 / 1000 : 0; // -0.5..0.5
    const pan = Math.max(0, Math.min(1, n.pan / 127 + dpan)), gl = Math.cos(pan * Math.PI / 2) * gain, gr = Math.sin(pan * Math.PI / 2) * gain;
    const base = (n.n - (ws ? ws.unity : 60)) * 100 + (ws ? ws.fine : 0);
    const loop = ws && ws.loop;
    const i0 = Math.max(0, Math.round(n.t * SR)), off = n.drum ? 1e9 : n.e;
    let pos = 0, db = 0, state = 0, env = 0, step = 0, vol = 1;
    for (let i = i0; i < LEN; i++) {
      const t = i / SR, age = t - n.t;
      if ((i - i0) % 64 === 0) { step = Math.pow(2, (base + (n.drum ? 0 : wartosc(k.podc, t))) / 1200) * w.rate / SR; vol = wartosc(k.glos, t); }
      if (state < 3 && t >= off) { state = 3; db = env > 0 ? 20 * Math.log10(env) : -96; }
      if (m.cutAt !== undefined && t >= m.cutAt && state < 4) { state = 4; db = env > 0 ? 20 * Math.log10(env) : -96; }
      if (state === 0) { env = att > 0 ? age / att : 1; if (env >= 1) { env = 1; state = 1; db = 0; } }
      else if (state === 1) { db -= dec > 0 ? 96 / (dec * SR) : 96; if (db <= susDb) { db = susDb; state = 2; } env = Math.pow(10, db / 20); }
      else if (state === 3) { db -= 96 / (rel * SR); env = Math.pow(10, db / 20); }
      else if (state === 4) { db -= 96 / (.02 * SR); env = Math.pow(10, db / 20); }
      if (state >= 1 && db < -80) break;
      const j = pos | 0, f = pos - j;
      let j1 = j + 1, j2 = j + 2;
      if (loop) { const end = loop[0] + loop[1]; if (j1 >= end) j1 -= loop[1]; if (j2 >= end) j2 -= loop[1]; }
      else if (j >= x.length - 2) break;
      const p0 = x[j > 0 ? j - 1 : 0], p1 = x[j], p2 = x[j1], p3 = x[j2] ?? 0;
      const s = (p1 + .5 * f * (p2 - p0 + f * (2 * p0 - 5 * p1 + 4 * p2 - p3 + f * (3 * (p1 - p2) + p3 - p0)))) * env * vol;
      L[i] += s * gl; R[i] += s * gr;
      pos += step; if (loop && pos >= loop[0] + loop[1]) pos -= loop[1];
    }
  }
  return [L, R];
}

// lekki pogłos (Freeverb w wersji mini)
function verb(ch, spread, wet) {
  const comb = [1557, 1617, 1491, 1422, 1277, 1356].map(n => ({ b: new Float32Array(n + spread), i: 0, s: 0 })), ap = [556, 441, 341].map(n => ({ b: new Float32Array(n + spread), i: 0 }));
  for (let i = 0; i < ch.length; i++) {
    const we = ch[i] * .16; let o = 0;
    for (const c of comb) { const y = c.b[c.i]; c.s = y * .65 + c.s * .35; c.b[c.i] = we + c.s * .76; c.i = (c.i + 1) % c.b.length; o += y; }
    for (const a of ap) { const y = a.b[a.i]; const v = -o + y; a.b[a.i] = o + y * .5; a.i = (a.i + 1) % a.b.length; o = v; }
    ch[i] += o * wet;
  }
}

// ta sama głośność każdego utworu i limiter na szczytach; wynik jako WAV
function wav([L, R]) {
  const LEN = L.length;
  let sq = 0; for (let i = 0; i < LEN; i++) sq += (L[i] * L[i] + R[i] * R[i]) / 2;
  const G = Math.pow(10, -14.5 / 20) / Math.sqrt(sq / LEN), CEIL = .92;
  const env = new Float32Array(LEN);
  for (let i = 0; i < LEN; i++) { const s = G * Math.max(Math.abs(L[i]), Math.abs(R[i])); env[i] = s > CEIL ? CEIL / s : 1; }
  const relK = 1 - Math.exp(-1 / (.08 * SR)), atkK = 1 - Math.exp(-1 / (.0015 * SR));
  for (let i = LEN - 2; i >= 0; i--) env[i] = Math.min(env[i], env[i + 1] + (1 - env[i + 1]) * atkK);
  for (let i = 1; i < LEN; i++) env[i] = Math.min(env[i], env[i - 1] + (1 - env[i - 1]) * relK);
  // ucina ciszę na końcu (np. gdy MIDI się wycisza, a nuty jeszcze „grają”)
  let ost = LEN - 1;
  while (ost > 0 && G * Math.max(Math.abs(L[ost]), Math.abs(R[ost])) < .004) ost--;
  const N = Math.min(LEN, ost + SR);
  const b = Buffer.alloc(44 + N * 4);
  b.write('RIFF', 0); b.writeUInt32LE(36 + N * 4, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(2, 22); b.writeUInt32LE(SR, 24); b.writeUInt32LE(SR * 4, 28); b.writeUInt16LE(4, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(N * 4, 40);
  [L, R].forEach((s, c) => { for (let i = 0; i < N; i++) b.writeInt16LE(Math.round(Math.max(-1, Math.min(1, s[i] * G * env[i])) * 32767), 44 + i * 4 + c * 2); });
  return b;
}

/* ---------- pliki i lista ---------- */
const slug = s => s.toLowerCase().replace(/ł/g, 'l').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

fs.mkdirSync(cel, { recursive: true });
let lista = [];
if (fs.existsSync(plikListy)) lista = JSON.parse(fs.readFileSync(plikListy, 'utf8').replace(/^[\s\S]*?window\.RADIO_LISTA\s*=\s*/, '').replace(/;\s*$/, ''));

const midi = fs.readdirSync(zrodlo).filter(f => /\.midi?$/i.test(f)).sort();
for (const [nr, f] of midi.entries()) {
  const nazwa = f.replace(/\.midi?$/i, ''), plik = slug(nazwa) + '.mp3', mp3 = path.join(cel, plik);
  if (fs.existsSync(mp3) && lista.some(u => u.plik === plik)) continue;
  try {
    const utwor = rozpisz(czytajMidi(path.join(zrodlo, f)));
    const stereo = graj(utwor);
    verb(stereo[0], 0, .22); verb(stereo[1], 23, .22);
    execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'wav', '-i', 'pipe:0', '-c:a', 'libmp3lame', '-b:a', '80k', mp3], { input: wav(stereo), maxBuffer: 1 << 20 });
    const czesci = nazwa.split(' - ');
    const sekundy = +execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', mp3]).toString();
    lista = lista.filter(u => u.plik !== plik).concat({ plik, wykonawca: czesci.length > 1 ? czesci[0] : '', tytul: czesci.slice(czesci.length > 1 ? 1 : 0).join(' - '), sekundy: Math.round(sekundy * 100) / 100 });
    console.log(`${nr + 1}/${midi.length} ${plik} ${Math.round(sekundy)} s`);
  } catch (e) {
    console.log(`${nr + 1}/${midi.length} BŁĄD ${f}: ${e.message}`);
  }
}

// kolejność grania: utwory tego samego wykonawcy rozrzucone równo po całej liście
const grupy = new Map();
lista.forEach(u => { const k = u.wykonawca.toLowerCase(); if (!grupy.has(k)) grupy.set(k, []); grupy.get(k).push(u); });
const miejsca = [];
[...grupy.keys()].sort().forEach((k, g) => {
  const utwory = grupy.get(k).sort((a, b) => a.plik.localeCompare(b.plik));
  utwory.forEach((u, i) => miejsca.push([(i + (g * .618034 % 1)) / utwory.length, u]));
});
lista = miejsca.sort((a, b) => a[0] - b[0]).map(x => x[1]);

fs.writeFileSync(plikListy,
  '// Playlista Tadzio Radio (kolejność grania). Tworzy ją skrypty/radio_z_midi.js.\n' +
  'window.RADIO_LISTA = [\n' + lista.map(u => '  ' + JSON.stringify(u)).join(',\n') + '\n];\n');
console.log(`lista: ${lista.length} utworów, ${Math.round(lista.reduce((a, u) => a + u.sekundy, 0) / 60)} min`);
