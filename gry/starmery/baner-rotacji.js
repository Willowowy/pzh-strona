// Slajd banera na stronie głównej: trójka z dzisiejszej rotacji Guitar Star-mery (dane z rotacja.js).
(function () {
  var slajd = document.getElementById('baner-rotacja');
  if (!slajd || !window.ROTACJA) return;
  var pokazane = '';

  function el(tag, klasa, tekst) {
    var e = document.createElement(tag);
    if (klasa) e.className = klasa;
    if (tekst) e.textContent = tekst;
    return e;
  }
  var tytul = el('span', 'br-tytul'), okladki = el('span', 'br-okladki'), stopka = el('span', 'br-stopka');
  slajd.append(tytul, okladki, stopka);

  function rysuj() {
    var dziala = ROTACJA.dziala(), ms = ROTACJA.doZmiany(),
        ids = dziala ? ROTACJA.dzis() : ROTACJA.trojka();
    var min = Math.max(1, Math.ceil(ms / 60000)), za = (min >= 60 ? Math.floor(min / 60) + ' h ' : '') + (min % 60) + ' min';
    var start = new Date(Date.now() + ms).toLocaleDateString('pl-PL', { timeZone: 'Europe/Warsaw', day: 'numeric', month: 'long' });
    tytul.textContent = dziala ? 'Dziś w Guitar Star-mery' : 'Od ' + start + ' trzy piosenki dziennie';
    stopka.textContent = (dziala ? 'Nowa trójka za ' + za : 'Pierwsza trójka w rotacji') + ' · ZAGRAJ ▶';

    if (ids.join() === pokazane) return;
    pokazane = ids.join();
    okladki.textContent = '';
    ids.forEach(function (id) {
      var o = ROTACJA.opis(id), kafel = el('span', 'br-piosenka'), img = el('img');
      img.src = 'gry/starmery/piosenki/' + id + '/okladka.png';
      img.alt = '';
      kafel.append(img, el('b', '', o.nazwa));
      okladki.append(kafel);
    });
  }
  rysuj();
  setInterval(rysuj, 30000);
})();
