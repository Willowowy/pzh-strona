// Tablica wyników Guitar Star-mery. Używa jej gra (wpisywanie) i panel na starmery.html (wyświetlanie).
window.TABLICA = (function () {
  // ▼▼▼ ADRES BAZY FIREBASE (Realtime Database), bez ukośnika na końcu. ▼▼▼
  // np. 'https://nazwa-default-rtdb.europe-west1.firebasedatabase.app'
  // Puste = tryb próbny: wyniki leżą w przeglądarce gracza i każdy widzi tylko swoje.
  // Reguły do wklejenia w bazie: skrypty/firebase-reguly.json
  var BAZA = 'https://pzh-starmery-default-rtdb.europe-west1.firebasedatabase.app';

  // jeden wpis na ksywkę: klucz bez znaków, których Firebase nie przyjmuje
  function klucz(nick) { return nick.toLowerCase().replace(/[.$#\[\]\/\u0000-\u001f\u007f]/g, '_'); }

  /* ---------- tryb próbny: localStorage ---------- */
  var KLUCZ = 'starmery-tablica';
  function wszystko() { try { return JSON.parse(localStorage.getItem(KLUCZ)) || {}; } catch (e) { return {}; } }
  var lokalnie = {
    lokalna: true,
    pobierz: async function (piosenka, poziom, tory) {
      return wszystko()[piosenka + '|' + poziom + '|' + tory] || [];
    },
    dodaj: async function (piosenka, poziom, tory, wpis) {
      var w = wszystko(), k = piosenka + '|' + poziom + '|' + tory, lista = w[k] || [];
      function ten(x) { return klucz(x.nick) === klucz(wpis.nick); }
      var stary = lista.find(ten), lepszy = !stary || wpis.pkt > stary.pkt;
      if (lepszy) {
        lista = lista.filter(function (x) { return !ten(x); }).concat(wpis).sort(function (a, b) { return b.pkt - a.pkt; });
        w[k] = lista;
        localStorage.setItem(KLUCZ, JSON.stringify(w));
      }
      var i = lista.findIndex(ten);
      return { miejsce: i + 1, pkt: lista[i].pkt, lepszy: lepszy };
    }
  };

  /* ---------- wspólna tablica: Firebase Realtime Database przez zwykły fetch ---------- */
  async function pytaj(url, opcje) {
    var o = await fetch(url, Object.assign({ signal: AbortSignal.timeout(8000) }, opcje));
    if (!o.ok) throw new Error('baza: ' + o.status);
    return o.json();
  }
  // osobna tablica na każdą piosenkę, poziom i liczbę torów
  function deska(piosenka, poziom, tory) { return BAZA + '/wyniki/' + piosenka + '/' + poziom + '-' + tory; }
  var wspolnie = {
    lokalna: false,
    pobierz: async function (piosenka, poziom, tory) {
      var o = await pytaj(deska(piosenka, poziom, tory) + '.json?orderBy=%22pkt%22&limitToLast=10');
      return Object.values(o || {}).sort(function (a, b) { return b.pkt - a.pkt || a.kiedy - b.kiedy; });
    },
    dodaj: async function (piosenka, poziom, tory, wpis) {
      var d = deska(piosenka, poziom, tory), moj = d + '/' + encodeURIComponent(klucz(wpis.nick)) + '.json';
      var stary = await pytaj(moj), lepszy = !stary || wpis.pkt > stary.pkt;
      if (lepszy) {
        await pytaj(moj, { method: 'PUT', body: JSON.stringify({ nick: wpis.nick, pkt: wpis.pkt, acc: wpis.acc, s: wpis.s, kiedy: { '.sv': 'timestamp' } }) });
      }
      var pkt = lepszy ? wpis.pkt : stary.pkt, miejsce = 0; // 0 = nie udało się sprawdzić miejsca
      try {
        var wyzej = await pytaj(d + '.json?orderBy=%22pkt%22&startAt=' + (pkt + 1));
        miejsce = Object.keys(wyzej || {}).length + 1;
      } catch (e) {}
      return { miejsce: miejsce, pkt: pkt, lepszy: lepszy };
    }
  };

  return BAZA ? wspolnie : lokalnie;
})();
