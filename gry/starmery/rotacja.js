// Dzienna rotacja Guitar Star-mery: codziennie o 16:00 (czasu polskiego) wchodzą trzy inne piosenki.
// Używa jej gra, tablica wyników na starmery.html i baner na stronie głównej.
window.ROTACJA = (function () {
  // kolejność w rotacji: [folder w piosenki/, tytuł, wykonawca]
  // nowa piosenka = nowa linijka tutaj i <script> w index.html gry
  var PIOSENKI = [
    ['niepowstrzymany', 'Niepowstrzymany', 'Gimpson'],
    ['materacci', 'Materacci', 'Norbi feat. Robert Rozmus'],
    ['mortal-kumbia', 'Mortal Kumbia', 'Bukano'],
    ['moj-przyjaciel-grubas', 'Mój Przyjaciel Grubas 2', 'Gimpson, Kolega Ignacy'],
    ['rezerwisci', 'Rezerwiści', 'Tomasz Niecik'],
    ['cma', 'Ćma', 'Jakub Chuptyś'],
    ['diddy-tv', 'Diddy TV Theme', 'Diddy Dick i Dom'],
    ['lodolamacz', 'Lodołamacz', 'Tomasz Niecik'],
    ['d-jak-dycha', 'D jak Dycha', 'Dycha'],
    ['powiedziala-tak', 'Powiedziała Tak', 'Kuba Chuptyś'],
    ['arab-money', 'Arab Money', 'Busta Rhymes'],
    ['szwagry-theme', 'Szwagry Theme', 'ŚmiechawaTV'],
    ['byrds-mylk-attic', 'Byrds Mylk Attic', 'Amber Attic'],
    ['ganja-trip', 'Ganja Trip', 'Kamil Bednarek']
  ];
  var ILE = 3, GODZINA = 16, DOBA = 86400000;
  // pierwsza zmiana: 2 stycznia 2027 o 16:00; wcześniej dostępne są wszystkie piosenki
  var START = Date.UTC(2027, 0, 2) / DOBA;

  // godzina na polskich zegarach, zapisana jako liczba (jakby to był czas UTC)
  var ZEGAR = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Warsaw', hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' });
  function polski(kiedy) {
    var c = {};
    ZEGAR.formatToParts(kiedy || new Date()).forEach(function (x) { c[x.type] = +x.value; });
    return Date.UTC(c.year, c.month - 1, c.day, c.hour, c.minute, c.second);
  }
  // „doba” rotacji trwa od 16:00 do 16:00
  function numer(kiedy) { return Math.floor((polski(kiedy) - GODZINA * 3600000) / DOBA); }
  function trojka(n) { // piosenki w rotacji o numerze n (liczonym od startu)
    var k = Math.max(0, n - START), w = [];
    for (var i = 0; i < ILE; i++) w.push(PIOSENKI[(k * ILE + i) % PIOSENKI.length][0]);
    return w;
  }
  function wszystkie() { return PIOSENKI.map(function (p) { return p[0]; }); }

  return {
    numer: numer,
    dziala: function (kiedy) { return numer(kiedy) >= START; },
    // piosenki do grania teraz
    dzis: function (kiedy) { var n = numer(kiedy); return n >= START ? trojka(n) : wszystkie(); },
    // najbliższa trójka po starcie (przed startem: ta pierwsza)
    trojka: function (kiedy) { return trojka(numer(kiedy)); },
    // dzień (np. „5.01”), w którym piosenka znowu wejdzie o 16:00
    wraca: function (id, kiedy) {
      var n = Math.max(numer(kiedy) + 1, START);
      for (var d = n; d < n + PIOSENKI.length; d++) {
        if (trojka(d).indexOf(id) >= 0) {
          var data = new Date(d * DOBA);
          return data.getUTCDate() + '.' + String(data.getUTCMonth() + 1).padStart(2, '0');
        }
      }
      return '';
    },
    // ile milisekund do następnej zmiany (przed startem: do startu)
    doZmiany: function (kiedy) {
      var n = Math.max(numer(kiedy) + 1, START);
      return n * DOBA + GODZINA * 3600000 - polski(kiedy);
    },
    opis: function (id) {
      var p = PIOSENKI.filter(function (x) { return x[0] === id; })[0];
      return p ? { id: p[0], nazwa: p[1], autor: p[2] } : null;
    }
  };
})();
