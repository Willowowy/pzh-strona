// Panel „Tablica wyników” obok gry (starmery.html). Gra przysyła listę piosenek i to, co jest w niej wybrane.
(function () {
  var gra = document.getElementById('mh-gra'), lista = document.getElementById('tab-lista');
  if (!gra || !lista || !window.TABLICA) return;
  var polePiosenka = document.getElementById('tab-piosenka');
  var zGry = '', ja = null, numer = 0, poziomy = {};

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
      wyniki = await TABLICA.pobierz(polePiosenka.value);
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
      var kto = el('span', 'kto'), nick = el('span', 'nick', w.nick);
      nick.title = w.nick;
      kto.append(nick, el('small', '', (poziomy[w.poziom] || w.poziom) + ' · ' + w.tory + (w.tory === 4 ? ' tory' : ' torów')));
      li.append(kto, pkt);
      lista.append(li);
    });
  }

  addEventListener('message', function (e) {
    var m = e.data;
    if (e.source !== gra.contentWindow || !m || m.typ !== 'starmery') return;
    poziomy = m.poziomy;
    // w panelu są tylko piosenki z dzisiejszej rotacji, więc po jej zmianie układamy listę od nowa
    var ids = m.piosenki.map(function (p) { return p.id; }).join();
    if (ids !== lista.dataset.ids) {
      lista.dataset.ids = ids;
      opcje(polePiosenka, m.piosenki.map(function (p) { return [p.id, p.nazwa]; }));
      zGry = '';
    }
    // przeskakujemy tylko, gdy w grze zmieniła się piosenka (inaczej nie nadpisujemy wyboru w panelu)
    var w = m.nowy || m.wybor;
    if (m.nowy) ja = m.nowy.nick.toLowerCase();
    else if (m.wybor.piosenka === zGry) return;
    zGry = m.wybor.piosenka;
    polePiosenka.value = w.piosenka;
    pokaz();
  });
  polePiosenka.onchange = pokaz;
  document.getElementById('tab-nota').hidden = !TABLICA.lokalna;

  // gra mogła wystartować przed panelem albo po nim, więc prosimy o dane w obu momentach
  function halo() { gra.contentWindow.postMessage({ typ: 'starmery-halo' }, '*'); }
  gra.addEventListener('load', halo);
  halo();
})();
