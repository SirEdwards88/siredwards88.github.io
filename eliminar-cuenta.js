// Eliminación externa de cuentas de Sir Edwards Quiz.
//
// Flujo: Google -> POST /auth/google/existing (NUNCA crea cuenta; devuelve un permiso de 10 minutos que solo sirve para
// borrar) -> confirmación -> DELETE /me -> limpieza local (solo si los datos de este navegador son de esa cuenta).
// El permiso y la identidad viven únicamente en memoria: no se guarda nada en el navegador. Un reintento usa el mismo
// permiso y, por tanto, solo puede afectar a la cuenta identificada.
//
// Vive fuera de /sir-edwards-quiz/ a propósito: así Android no la abre en la aplicación ni la controla su service worker.
(function () {
  'use strict';

  var API = 'https://sir-edwards-quiz-api.sir-edwards-quiz.workers.dev';
  var CLIENT_ID = '1803965811-j31ph0umm7juha2hqa1ld2201dhgp97d.apps.googleusercontent.com';
  var QUIZ_SCOPE = location.origin + '/sir-edwards-quiz/';
  var NONCE_MS = 4 * 60 * 1000;

  var grant = null;   // {token, id}
  var busy = false;
  var nonceTimer = null;

  function $(id) { return document.getElementById(id); }
  function say(text) { $('aviso').textContent = text || ''; }
  function step(name) {
    ['identificar', 'confirmar', 'hecho'].forEach(function (s) { $('paso-' + s).hidden = s !== name; });
    var title = $('t-' + name);
    if (title && name !== 'identificar') title.focus();
  }

  function api(method, path, body, token) {
    var headers = {};
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    if (token) headers.Authorization = 'Bearer ' + token;
    var ctrl = new AbortController();
    var t = setTimeout(function () { ctrl.abort(); }, 15000);
    return fetch(API + path, { method: method, headers: headers, body: body !== undefined ? JSON.stringify(body) : undefined, cache: 'no-store', credentials: 'omit', signal: ctrl.signal })
      .then(function (res) {
        return res.json().catch(function () { return null; }).then(function (data) {
          clearTimeout(t);
          if (res.ok && data) return data;
          var err = new Error('http'); err.status = res.status; err.code = data && data.error && data.error.code; throw err;
        });
      }, function () { clearTimeout(t); var e = new Error('network'); e.network = true; throw e; });
  }

  var MSG = {
    network: 'No hay conexión con el servidor. Comprueba tu red y vuelve a intentarlo.',
    maintenance: 'Estamos de mantenimiento. Inténtalo en un rato.',
    rate_limited: 'Demasiados intentos seguidos. Espera un minuto.',
    google: 'No se ha podido cargar el acceso de Google. Comprueba tu conexión o los bloqueadores del navegador.',
    other: 'No se ha podido completar. Vuelve a intentarlo en un momento.'
  };
  function message(err) { return err && err.network ? MSG.network : MSG[err && err.code] || MSG.other; }

  // ---- 1) Identificación -------------------------------------------------------
  function loadGoogle() {
    return new Promise(function (resolve, reject) {
      if (window.google && google.accounts && google.accounts.id) return resolve();
      var s = document.createElement('script');
      var t = setTimeout(function () { s.remove(); reject({ code: 'google' }); }, 12000);
      s.src = 'https://accounts.google.com/gsi/client';
      s.async = true;
      s.onload = function () { clearTimeout(t); if (window.google && google.accounts) resolve(); else reject({ code: 'google' }); };
      s.onerror = function () { clearTimeout(t); s.remove(); reject({ code: 'google' }); };
      document.head.appendChild(s);
    });
  }

  function showButton() {
    clearTimeout(nonceTimer);
    $('reintentar').hidden = true;
    Promise.all([loadGoogle(), api('GET', '/auth/nonce')]).then(function (r) {
      google.accounts.id.initialize({ client_id: CLIENT_ID, callback: onCredential, auto_select: false, nonce: r[1].nonce });
      $('google').textContent = '';
      google.accounts.id.renderButton($('google'), { type: 'standard', theme: 'filled_black', size: 'large', text: 'signin_with', shape: 'pill', locale: 'es' });
      nonceTimer = setTimeout(function () { if (!grant) showButton(); }, NONCE_MS); // el nonce caduca a los 5 minutos
    }).catch(function (err) {
      $('google').textContent = '';
      say(message(err));
      $('reintentar').hidden = false;
    });
  }

  function onCredential(resp) {
    if (busy || !resp || !resp.credential) return;
    busy = true;
    clearTimeout(nonceTimer);
    say('Comprobando…');
    api('POST', '/auth/google/existing', { credential: resp.credential }).then(function (d) {
      if (!d.delete_token || !d.player || typeof d.player.id !== 'string') throw new Error('respuesta');
      grant = { token: d.delete_token, id: d.player.id };
      $('nombre').textContent = String(d.player.display_name || 'Jugador');
      $('identificador').textContent = d.player.id;
      $('entiendo').checked = false;
      $('eliminar').disabled = true;
      say('');
      step('confirmar');
    }).catch(function (err) {
      if (err.code === 'account_not_found') {
        say('No hay ninguna cuenta de Sir Edwards Quiz con ese acceso de Google. No se ha creado ninguna. Si acabas de eliminarla, ya está hecho; si no, prueba con otra cuenta.');
      } else say(message(err));
      showButton(); // cada intento gasta su nonce
    }).then(function () { busy = false; });
  }

  // ---- 2) Borrado --------------------------------------------------------------
  function restart(text) {
    grant = null;
    step('identificar');
    say(text);
    showButton();
  }

  function remove() {
    if (busy || !grant || !$('entiendo').checked) return;
    busy = true;
    var mine = grant;
    $('eliminar').disabled = true; $('otra').disabled = true;
    say('Eliminando…');
    api('DELETE', '/me', { confirm: mine.id }, mine.token).then(function (d) {
      if (d.deleted !== true) throw new Error('respuesta');
      grant = null;
      return window.SEQAccountCleanup.forget(mine.id, QUIZ_SCOPE).then(function (result) {
        $('resultado-local').textContent = result === 'wiped'
          ? 'También se han borrado los datos de esa cuenta guardados en este navegador y sus avisos.'
          : result === 'other'
            ? 'Los datos del juego guardados en este navegador son de otra cuenta: no se han tocado.'
            : 'En este navegador no constaban datos de esa cuenta: no se ha tocado nada.';
        say('');
        step('hecho');
      });
    }).catch(function (err) {
      if (err.status === 401) return restart('El permiso ha caducado. Identifícate otra vez: si la cuenta ya no aparece, es que se eliminó.');
      // Se conserva el mismo permiso: repetir es seguro y solo afecta a esta cuenta.
      say(message(err) + ' Puedes pulsar «Eliminar mi cuenta» otra vez.');
      $('eliminar').disabled = !$('entiendo').checked;
    }).then(function () { busy = false; $('otra').disabled = false; });
  }

  $('reintentar').addEventListener('click', function () { say(''); showButton(); });
  $('entiendo').addEventListener('change', function () { $('eliminar').disabled = busy || !this.checked; });
  $('eliminar').addEventListener('click', remove);
  $('otra').addEventListener('click', function () { if (!busy) restart(''); });
  showButton();
})();
