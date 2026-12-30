// Ranking „Chlaśnij Niecika” (niecik.html): ramka obok gry i zapis wyniku po rzucie.
// Ta sama baza Firebase co Star-mery, osobny dział. Reguły bazy: skrypty/firebase-reguly.json
window.RANKING_NIECIKA = (function () {
  var DESKA = 'https://pzh-starmery-default-rtdb.europe-west1.firebasedatabase.app/niecik/wyniki';
  var lista = document.getElementById('tab-lista'), ja = null, numer = 0;

  // jeden wpis na ksywkę: klucz bez znaków, których Firebase nie przyjmuje
  function klucz(nick) { return nick.toLowerCase().replace(/[.$#\[\]\/\u0000-\u001f\u007f]/g, '_'); }
  function metry(m) { return m.toFixed(1).replace('.', ',') + ' m'; }

  async function pytaj(url, opcje) {
    var o = await fetch(url, Object.assign({ signal: AbortSignal.timeout(8000) }, opcje));
    if (!o.ok) throw new Error('baza: ' + o.status);
    return o.json();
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
    try {
      var o = await pytaj(DESKA + '.json?orderBy=%22m%22&limitToLast=10');
      wyniki = Object.values(o || {}).sort(function (a, b) { return b.m - a.m || a.kiedy - b.kiedy; });
    } catch (e) {
      if (moj === numer) komunikat('Nie udało się wczytać tablicy.');
      return;
    }
    if (moj !== numer) return; // w międzyczasie poszło nowsze zapytanie
    if (!wyniki.length) { komunikat('Jeszcze nikt. Bądź pierwszy!'); return; }
    lista.textContent = '';
    wyniki.forEach(function (w) {
      var li = el('li', ja && klucz(w.nick) === ja ? 'ja' : ''), nick = el('span', 'nick', w.nick);
      nick.title = w.nick;
      li.append(nick, el('span', 'pkt', metry(w.m)));
      lista.append(li);
    });
  }

  // Zostaje najdłuższy rzut danej ksywki. Zwraca { lepszy, m, miejsce } (miejsce 0 = nie udało się sprawdzić).
  async function dodaj(nick, m) {
    var moj = DESKA + '/' + encodeURIComponent(klucz(nick)) + '.json';
    var stary = await pytaj(moj), lepszy = !stary || m > stary.m;
    if (lepszy) await pytaj(moj, { method: 'PUT', body: JSON.stringify({ nick: nick, m: m, kiedy: { '.sv': 'timestamp' } }) });
    var najlepszy = lepszy ? m : stary.m, miejsce = 0;
    try {
      var wyzej = await pytaj(DESKA + '.json?orderBy=%22m%22&startAt=' + (najlepszy + 0.01));
      miejsce = Object.keys(wyzej || {}).length + 1;
    } catch (e) {}
    ja = klucz(nick);
    pokaz();
    return { lepszy: lepszy, m: najlepszy, miejsce: miejsce };
  }

  pokaz();
  return { dodaj: dodaj, odswiez: pokaz, metry: metry };
})();
