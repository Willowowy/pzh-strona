/* =========================================================
   TADZIO RADIO – udawane radio internetowe
   Gra w kółko playlistę z dzwieki/radio/lista.js (window.RADIO_LISTA).
   "Na żywo": który utwór leci i w którym miejscu wynika z zegara,
   więc wszyscy słuchacze trafiają w ten sam moment, a STOP nie
   pauzuje audycji.
   Nowe utwory z MIDI: node skrypty/radio_z_midi.js "folder z MIDI"
   ========================================================= */
(function () {
  var radio = document.getElementById('radio');
  if (!radio) return;
  var dzwiek = document.getElementById('radio-dzwiek');
  var graj = document.getElementById('radio-graj');
  var wycisz = document.getElementById('radio-wycisz');
  var glosnosc = document.getElementById('radio-glosnosc');
  var status = document.getElementById('radio-status');

  var lista = window.RADIO_LISTA || [];
  var calosc = lista.reduce(function (a, u) { return a + u.sekundy; }, 0);
  var wlaczone = false, nr = -1; // nr = utwór załadowany do odtwarzacza

  /* napis stoi w miejscu; przewija się tylko wtedy, gdy nie mieści się na wyświetlaczu */
  function dopasuj() {
    var pas = status.parentNode;
    pas.classList.remove('dlugi');
    pas.classList.toggle('dlugi', status.offsetWidth > pas.clientWidth);
  }
  function napis(t) {
    if (status.textContent === t) return; // ten sam napis: nie zaczynamy przewijania od nowa
    status.textContent = t;
    dopasuj();
  }
  addEventListener('resize', dopasuj);

  /* przyciski to same ikonki: podmieniamy obrazek i dymek z opisem */
  var IKONY = 'obrazki/radio/';
  ['stop.png', 'glosnik-wyciszony.png'].forEach(function (p) { new Image().src = IKONY + p; }); // bez mignięcia przy pierwszym kliknięciu
  function ikona(przycisk, plik, opis) {
    var img = przycisk.firstElementChild;
    if (img.getAttribute('src') !== IKONY + plik) img.src = IKONY + plik;
    przycisk.title = opis;
  }

  function wyglad() {
    ikona(graj, wlaczone ? 'stop.png' : 'graj.png', wlaczone ? 'Stop' : 'Graj');
    graj.setAttribute('aria-label', wlaczone ? 'Stop' : 'Graj');
    ikona(wycisz, dzwiek.muted ? 'glosnik-wyciszony.png' : 'glosnik.png', dzwiek.muted ? 'Włącz głos' : 'Wycisz');
    radio.classList.toggle('gra', wlaczone && !dzwiek.paused && !dzwiek.muted);
  }

  /* co "leci teraz na antenie": który utwór i od której sekundy */
  function teraz() {
    var t = (Date.now() / 1000) % calosc, i = 0;
    while (i < lista.length - 1 && t >= lista[i].sekundy) t -= lista[i++].sekundy;
    return { nr: i, sek: t };
  }

  /* przeskakuje do właściwego miejsca w załadowanym utworze */
  function dostroj() {
    if (!isFinite(dzwiek.duration) || !dzwiek.duration) return;
    var t = teraz();
    dzwiek.currentTime = t.nr === nr ? Math.max(0, Math.min(t.sek, dzwiek.duration - 0.5)) : 0;
  }

  function odtwarzaj() {
    dzwiek.play().catch(function (e) { if (wlaczone && e.name !== 'AbortError') stop('BRAK SYGNAŁU'); });
  }

  function nastaw(i) { // ładuje utwór; miejsce w nim ustawi dostroj() po wczytaniu nagłówka
    nr = i;
    dzwiek.src = 'dzwieki/radio/' + lista[i].plik;
    odtwarzaj();
  }

  function start() {
    if (!calosc) return napis('BRAK SYGNAŁU');
    wlaczone = true;
    napis('STROJENIE...');
    var t = teraz();
    if (t.nr !== nr || dzwiek.error) nastaw(t.nr);
    else { dostroj(); odtwarzaj(); }
    wyglad();
  }

  function stop(komunikat) {
    wlaczone = false;
    dzwiek.pause();
    napis(komunikat || 'RADIO WYŁĄCZONE');
    wyglad();
  }

  graj.addEventListener('click', function () { if (wlaczone) stop(); else start(); });

  wycisz.addEventListener('click', function () {
    dzwiek.muted = !dzwiek.muted;
    wycisz.setAttribute('aria-pressed', dzwiek.muted);
    wyglad();
  });

  function ustawGlosnosc() {
    dzwiek.volume = glosnosc.value / 100;
    try { localStorage.setItem('pzh-radio-vol', glosnosc.value); } catch (e) {}
  }
  try {
    var zapisana = localStorage.getItem('pzh-radio-vol');
    if (zapisana !== null) glosnosc.value = zapisana;
  } catch (e) {}
  ustawGlosnosc();
  glosnosc.addEventListener('input', ustawGlosnosc);

  dzwiek.addEventListener('loadedmetadata', dostroj);
  dzwiek.addEventListener('playing', function () {
    var u = lista[nr];
    napis('♪ ' + (u.wykonawca ? u.wykonawca + ' – ' : '') + u.tytul + ' ♪');
    wyglad();
  });
  dzwiek.addEventListener('waiting', function () { if (wlaczone) napis('BUFOROWANIE...'); });
  /* koniec utworu: następny z anteny (a gdy zegar jest o włos z tyłu, po prostu kolejny z listy) */
  dzwiek.addEventListener('ended', function () {
    if (!wlaczone) return;
    var t = teraz();
    nastaw(t.nr === nr ? (nr + 1) % lista.length : t.nr);
  });
  /* np. klawisze multimedialne na klawiaturze pauzują dźwięk poza naszym przyciskiem */
  dzwiek.addEventListener('pause', function () { if (wlaczone && dzwiek.paused && !dzwiek.ended) stop(); });
  dzwiek.addEventListener('error', function () { nr = -1; stop('BRAK SYGNAŁU'); });

  /* film z materacami zagłusza radio */
  var film = document.getElementById('materacci-film');
  if (film) {
    film.addEventListener('play', function () { dzwiek.volume = 0; });
    film.addEventListener('pause', ustawGlosnosc);
    film.addEventListener('ended', ustawGlosnosc);
  }
})();
