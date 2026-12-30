// Panel „Tablica wyników” obok gry (starmery.html). Gra przysyła listę piosenek i to, co jest w niej wybrane.
(function () {
  var gra = document.getElementById('mh-gra'), lista = document.getElementById('tab-lista');
  if (!gra || !lista || !window.TABLICA) return;
  var polePiosenka = document.getElementById('tab-piosenka'),
      polePoziom = document.getElementById('tab-poziom'),
      poleTory = document.getElementById('tab-tory');
  var zGry = '', ja = null, numer = 0;

  function opcje(pole, pary) {
    pole.textContent = '';
    pary.forEach(function (p) { pole.add(new Option(p[1], p[0])); });
  }
  function el(tag, klasa, tekst) { // ksywki wpisują ludzie, więc zawsze jako zwykły tekst, nigdy HTML
    var e = document.createElement(tag);
    if (klasa) e.className = klasa;
    if (tekst !== undefined) e.textContent = tekst;
    return e;
  }

  function komunikat(tekst) { lista.textContent = ''; lista.append(el('li', 'pusto', tekst)); }

  async function pokaz() {
    var moj = ++numer, wyniki;
    if (!TABLICA.lokalna) komunikat('Wczytuję…');
    try {
      wyniki = await TABLICA.pobierz(polePiosenka.value, polePoziom.value, +poleTory.value);
    } catch (e) {
      if (moj === numer) komunikat('Nie udało się wczytać tablicy.');
      return;
    }
    if (moj !== numer) return; // w międzyczasie wybrano coś innego
    if (!wyniki.length) { komunikat('Jeszcze nikt. Bądź pierwszy!'); return; }
    lista.textContent = '';
    wyniki.slice(0, 10).forEach(function (w) {
      var li = el('li', ja && w.nick.toLowerCase() === ja ? 'ja' : ''),
          gwiazdki = Math.max(0, Math.min(5, w.s | 0));
      var pkt = el('span', 'pkt', Math.round(w.pkt).toLocaleString('pl-PL'));
      pkt.append(el('small', '', '★'.repeat(gwiazdki) + '☆'.repeat(5 - gwiazdki) + ' ' + w.acc + '%'));
      var nick = el('span', 'nick', w.nick);
      nick.title = w.nick;
      li.append(nick, pkt);
      lista.append(li);
    });
  }

  addEventListener('message', function (e) {
    var m = e.data;
    if (e.source !== gra.contentWindow || !m || m.typ !== 'starmery') return;
    if (!polePiosenka.options.length) {
      opcje(polePiosenka, m.piosenki.map(function (p) { return [p.id, p.nazwa]; }));
      opcje(polePoziom, Object.entries(m.poziomy));
    }
    // przeskakujemy tylko, gdy w grze coś się zmieniło (inaczej nie nadpisujemy wyboru w panelu)
    var w = m.nowy || m.wybor, klucz = [m.wybor.piosenka, m.wybor.poziom, m.wybor.tory].join('|');
    if (m.nowy) ja = m.nowy.nick.toLowerCase();
    else if (klucz === zGry) return;
    zGry = klucz;
    polePiosenka.value = w.piosenka;
    polePoziom.value = w.poziom;
    poleTory.value = w.tory;
    pokaz();
  });
  polePiosenka.onchange = polePoziom.onchange = poleTory.onchange = pokaz;
  document.getElementById('tab-nota').hidden = !TABLICA.lokalna;

  // gra mogła wystartować przed panelem albo po nim, więc prosimy o dane w obu momentach
  function halo() { gra.contentWindow.postMessage({ typ: 'starmery-halo' }, '*'); }
  gra.addEventListener('load', halo);
  halo();
})();
