// Tablica wyników Guitar Star-mery. Używa jej gra (wpisywanie) i panel na starmery.html (wyświetlanie).
window.TABLICA = (function () {
  // ▼▼▼ ADRES BAZY FIREBASE (Realtime Database), bez ukośnika na końcu. ▼▼▼
  // np. 'https://nazwa-default-rtdb.europe-west1.firebasedatabase.app'
  // Puste = tryb próbny: wyniki leżą w przeglądarce gracza i każdy widzi tylko swoje.
  // Reguły do wklejenia w bazie: skrypty/firebase-reguly.json
  var BAZA = 'https://pzh-starmery-default-rtdb.europe-west1.firebasedatabase.app';

  // jeden wpis na ksywkę: klucz bez znaków, których Firebase nie przyjmuje
  function klucz(nick) { return nick.toLowerCase().replace(/[.$#\[\]\/\u0000-\u001f\u007f]/g, '_'); }

  // Jedna tablica na piosenkę. W bazie wyniki leżą osobno dla każdego poziomu i liczby torów,
  // a tu sklejamy je w jedną listę i przy każdym wyniku dopisujemy, na czym był zrobiony.
  var WARIANTY = [];
  ['easy', 'medium', 'hard', 'expert', 'popierdolony'].forEach(function (p) {
    [5, 4].forEach(function (t) { WARIANTY.push({ poziom: p, tory: t }); });
  });
  // listy (po jednej na wariant) -> najlepszy wynik każdej ksywki, od największego
  function scal(listy) {
    var naj = Object.create(null);
    listy.forEach(function (lista, i) {
      lista.forEach(function (w) {
        var k = klucz(w.nick);
        if (!naj[k] || w.pkt > naj[k].pkt) naj[k] = Object.assign({}, w, WARIANTY[i]);
      });
    });
    return Object.values(naj).sort(function (a, b) { return b.pkt - a.pkt || a.kiedy - b.kiedy; });
  }

  /* ---------- tryb próbny: localStorage ---------- */
  var KLUCZ = 'starmery-tablica';
  function wszystko() { try { return JSON.parse(localStorage.getItem(KLUCZ)) || {}; } catch (e) { return {}; } }
  var lokalnie = {
    lokalna: true,
    pobierz: async function (piosenka) {
      var w = wszystko();
      return scal(WARIANTY.map(function (v) { return w[piosenka + '|' + v.poziom + '|' + v.tory] || []; }));
    },
    dodaj: async function (piosenka, poziom, tory, wpis) {
      function ten(x) { return klucz(x.nick) === klucz(wpis.nick); }
      var stary = (await this.pobierz(piosenka)).find(ten), lepszy = !stary || wpis.pkt > stary.pkt;
      var w = wszystko(), k = piosenka + '|' + poziom + '|' + tory, lista = w[k] || [], tu = lista.find(ten);
      if (!tu || wpis.pkt > tu.pkt) {
        w[k] = lista.filter(function (x) { return !ten(x); }).concat(wpis);
        localStorage.setItem(KLUCZ, JSON.stringify(w));
      }
      var razem = await this.pobierz(piosenka), i = razem.findIndex(ten);
      return { miejsce: i + 1, pkt: razem[i].pkt, lepszy: lepszy };
    }
  };

  /* ---------- wspólna tablica: Firebase Realtime Database przez zwykły fetch ---------- */
  async function pytaj(url, opcje) {
    var o = await fetch(url, Object.assign({ signal: AbortSignal.timeout(8000) }, opcje));
    if (!o.ok) throw new Error('baza: ' + o.status);
    return o.json();
  }
  function deska(piosenka, w) { return BAZA + '/wyniki/' + piosenka + '/' + w.poziom + '-' + w.tory; }
  // to samo zapytanie o każdy wariant naraz (baza nie pozwala czytać całej piosenki jednym strzałem)
  function zKazdej(piosenka, koniec) {
    return Promise.all(WARIANTY.map(function (w) { return pytaj(deska(piosenka, w) + koniec); }));
  }
  var wspolnie = {
    lokalna: false,
    pobierz: async function (piosenka) {
      // 10 najlepszych z każdego wariantu zawsze wystarcza na wspólne TOP 10
      var listy = await zKazdej(piosenka, '.json?orderBy=%22pkt%22&limitToLast=10');
      return scal(listy.map(function (o) { return Object.values(o || {}); })).slice(0, 10);
    },
    dodaj: async function (piosenka, poziom, tory, wpis) {
      var k = klucz(wpis.nick), moj = '/' + encodeURIComponent(k) + '.json';
      var moje = await zKazdej(piosenka, moj);
      var i = WARIANTY.findIndex(function (w) { return w.poziom === poziom && w.tory === +tory; });
      if (!moje[i] || wpis.pkt > moje[i].pkt) {
        await pytaj(deska(piosenka, WARIANTY[i]) + moj, { method: 'PUT', body: JSON.stringify({ nick: wpis.nick, pkt: wpis.pkt, acc: wpis.acc, s: wpis.s, kiedy: { '.sv': 'timestamp' } }) });
      }
      // na wspólnej tablicy liczy się najlepszy wynik ksywki ze wszystkich wariantów
      var stary = Math.max.apply(null, moje.map(function (m) { return m ? m.pkt : 0; }));
      var lepszy = wpis.pkt > stary, pkt = Math.max(wpis.pkt, stary), miejsce = 0; // 0 = nie udało się sprawdzić miejsca
      try {
        var wyzej = await zKazdej(piosenka, '.json?orderBy=%22pkt%22&startAt=' + (pkt + 1)), inni = new Set();
        wyzej.forEach(function (o) { Object.keys(o || {}).forEach(function (x) { if (x !== k) inni.add(x); }); });
        miejsce = inni.size + 1;
      } catch (e) {}
      return { miejsce: miejsce, pkt: pkt, lepszy: lepszy };
    }
  };

  return BAZA ? wspolnie : lokalnie;
})();
