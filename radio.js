/* =========================================================
   TADZIO RADIO – udawane radio internetowe
   Gra w kółko jeden plik (data-src w <audio id="radio-dzwiek">).
   "Na żywo": miejsce w nagraniu wynika z zegara, więc wszyscy
   słuchacze trafiają w ten sam moment, a STOP nie pauzuje audycji.
   ========================================================= */
(function () {
  var radio = document.getElementById('radio');
  if (!radio) return;
  var dzwiek = document.getElementById('radio-dzwiek');
  var graj = document.getElementById('radio-graj');
  var wycisz = document.getElementById('radio-wycisz');
  var glosnosc = document.getElementById('radio-glosnosc');
  var status = document.getElementById('radio-status');

  var wlaczone = false;

  function napis(t) { status.textContent = t; }

  function wyglad() {
    graj.textContent = wlaczone ? '■ STOP' : '▶ GRAJ';
    radio.classList.toggle('gra', wlaczone && !dzwiek.paused && !dzwiek.muted);
  }

  /* przeskakuje do chwili, która "leci teraz na antenie" */
  function dostroj() {
    if (!isFinite(dzwiek.duration) || !dzwiek.duration) return;
    dzwiek.currentTime = (Date.now() / 1000) % dzwiek.duration;
  }

  function start() {
    wlaczone = true;
    napis('STROJENIE...');
    if (!dzwiek.getAttribute('src') || dzwiek.error) dzwiek.src = dzwiek.dataset.src;
    else dostroj();
    dzwiek.play().catch(function () { if (wlaczone) stop('BRAK SYGNAŁU'); });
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
    wycisz.textContent = dzwiek.muted ? 'WŁĄCZ GŁOS' : 'WYCISZ';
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
  dzwiek.addEventListener('playing', function () { napis('♪ NA ANTENIE: TADZIO RADIO – GRAMY DLA HYDRAULIKÓW ♪'); wyglad(); });
  dzwiek.addEventListener('waiting', function () { if (wlaczone) napis('BUFOROWANIE...'); });
  /* np. klawisze multimedialne na klawiaturze pauzują dźwięk poza naszym przyciskiem */
  dzwiek.addEventListener('pause', function () { if (wlaczone && dzwiek.paused) stop(); });
  dzwiek.addEventListener('error', function () { stop('BRAK SYGNAŁU'); });

  /* film z materacami zagłusza radio */
  var film = document.getElementById('materacci-film');
  if (film) {
    film.addEventListener('play', function () { dzwiek.volume = 0; });
    film.addEventListener('pause', ustawGlosnosc);
    film.addEventListener('ended', ustawGlosnosc);
  }
})();
