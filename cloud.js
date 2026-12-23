// Logowanie administratora i baza danych (Supabase). Odwiedzający tylko czytają przepisy.
(() => {
  const C = window.CONFIG || {};
  const ready = window.supabase && /^https:/.test(C.url || '');
  const sb = ready ? window.supabase.createClient(C.url, C.key) : null;
  const ok = r => { if (r.error) throw new Error(polish(r.error)); return r.data; };
  // Kto korzysta ze strony, ustalane przy wczytaniu: od tego zależy, która lista zakupów jest widoczna.
  const KEY = ready ? 'sb-' + new URL(C.url).hostname.split('.')[0] + '-auth-token' : '';
  const startedAdmin = !!(KEY && localStorage.getItem(KEY));
  window.shopOwner = () => startedAdmin ? 'admin' : 'guest';
  // Jednorazowo po aktualizacji: lista zalogowanego administratora przechodzi pod własny klucz.
  try {
    if (!localStorage.getItem('zakupy-wersja')) {
      if (startedAdmin) for (const k of ['', '-usuniete']) {
        const v = localStorage.getItem('zakupy' + k);
        if (v !== null) { localStorage.setItem('zakupy-admin' + k, v); localStorage.removeItem('zakupy' + k); }
      }
      localStorage.setItem('zakupy-wersja', '2');
    }
  } catch (e) {}
  // logowanie lub wylogowanie w innej karcie: przeładuj, żeby pokazać właściwą listę
  addEventListener('storage', e => { if (e.key === KEY && !!e.newValue !== startedAdmin) location.reload(); });
  const session = async () => sb ? (await sb.auth.getSession()).data.session : null;

  function polish(e) {
    const m = String(e && e.message || e);
    if (/invalid login/i.test(m)) return 'Zły e-mail lub hasło.';
    if (/not confirmed/i.test(m)) return 'Ten adres e-mail nie został potwierdzony.';
    if (/rate limit|too many|security purposes/i.test(m)) return 'Za dużo prób. Spróbuj za kilka minut.';
    if (/different from the old/i.test(m)) return 'Nowe hasło musi być inne niż poprzednie.';
    if (/password/i.test(m)) return 'Hasło jest zbyt słabe. Użyj co najmniej 8 znaków.';
    if (/row-level security|jwt|not authorized|permission denied/i.test(m)) return 'Brak uprawnień. Zaloguj się ponownie.';
    if (/fetch|network|load failed/i.test(m)) return 'Brak połączenia. Sprawdź internet.';
    if (/mime type/i.test(m)) return 'Ten rodzaj pliku nie jest obsługiwany. Wybierz zdjęcie JPG, PNG lub WebP.';
    if (/maximum allowed size|too large/i.test(m)) return 'Plik jest za duży.';
    return 'Coś poszło nie tak (' + m + ').';
  }

  // Jedno konto administratora. Inne konto jest od razu wylogowywane.
  let admin = null, rejected = false;
  async function isAdmin() {
    if (admin !== null) return admin;
    try {
      const s = await session();
      if (!s) return false;
      const r = await sb.from('admins').select('user_id').eq('user_id', s.user.id).maybeSingle();
      if (r.error) return false; // błąd sieci: spróbujemy przy następnym wywołaniu
      admin = !!r.data;
      if (!admin) { rejected = true; await sb.auth.signOut({ scope: 'local' }); }
      return admin;
    } catch (e) { return false; }
  }

  // Kolekcja w tym samym kształcie, którego używa strona.
  const cache = {};
  function collection(table) {
    if (cache[table]) return cache[table];
    let notify, fail, seq = 0, timer;
    const load = async () => {
      if (!notify) return;
      const n = ++seq;
      try {
        const rows = ok(await sb.from(table).select('id,data'));
        if (n === seq) notify({ docs: rows.map(r => ({ id: r.id, data: () => r.data })), metadata: { fromCache: false } });
      } catch (e) { if (n === seq && fail) fail(e); }
    };
    // przepisy odświeżamy od razu, listę zakupów raz po serii zapisów
    const changed = () => { seq++; if (table === 'recipes') return load(); clearTimeout(timer); timer = setTimeout(load, 300); };
    document.addEventListener('visibilitychange', () => { if (!document.hidden) load(); });
    addEventListener('online', load);
    return (cache[table] = {
      onSnapshot(f, onError) { notify = f; fail = onError; load(); },
      doc: id => ({
        set: async data => { seq++; ok(await sb.from(table).upsert({ id, data })); await changed(); },
        delete: async () => {
          seq++;
          const gone = ok(await sb.from(table).delete().eq('id', id).select('id'));
          // baza nie zgłasza błędu, gdy reguły zablokują usunięcie przepisu
          if (table === 'recipes' && !gone.length) throw new Error('Brak uprawnień albo przepis już nie istnieje.');
          await changed();
        }
      })
    });
  }

  const db = sb && {
    collection: path => collection(path === 'recipes' ? 'recipes' : 'shopping'),
    doc: path => collection('recipes').doc(path.split('/')[1])
  };

  const assets = {
    async upload(file) {
      const name = crypto.randomUUID() + '.' + (file.name.split('.').pop() || 'jpg').toLowerCase();
      ok(await sb.storage.from('photos').upload(name, file, { contentType: file.type }));
      return { id: name };
    }
    // celowo brak usuwania: pliki zdjęć zostają w magazynie
  };
  window.photoUrl = id => sb ? sb.storage.from('photos').getPublicUrl(id).data.publicUrl : '';

  window.claude = {
    async use(name) {
      if (!sb) return null;
      if (name === 'db') return db;
      if (name === 'user') return { id: async () => (await isAdmin()) ? (await session()).user.id : null };
      if (name === 'assets') return (await isAdmin()) ? assets : null;
      return null;
    }
  };

  document.addEventListener('DOMContentLoaded', () => {
    const d = document.createElement('div');
    d.id = 'auth'; d.hidden = true;
    d.innerHTML = `
      <h2 id="at">Logowanie właściciela</h2>
      <form id="af">
        <label id="le">E-mail<input id="ae" type="email" autocomplete="username"></label>
        <label id="lp">Hasło (min. 8 znaków)<input id="ap" type="password" minlength="8"></label>
        <div class="row"><button class="on" id="ago"></button></div>
      </form>
      <p id="am" role="status"></p>
      <div class="row" id="links"><button type="button" id="fg"></button></div>
      <div class="row" id="me"><button type="button" id="out">Wyloguj</button></div>`;
    document.body.append(d);
    const $ = id => document.getElementById(id);
    let mode = 'in', email = '';
    const show = (m, note) => {
      mode = m;
      const logged = m === 'me';
      $('at').textContent = { in: 'Logowanie właściciela', reset: 'Odzyskaj hasło', new: 'Ustaw nowe hasło', me: 'Twoje konto' }[m];
      $('af').hidden = logged;
      $('me').hidden = !logged;
      $('links').hidden = logged || m === 'new';
      $('le').hidden = m === 'new';
      $('lp').hidden = m === 'reset';
      $('ae').required = m !== 'new';
      $('ap').required = m !== 'reset';
      $('ap').autocomplete = m === 'new' ? 'new-password' : 'current-password';
      $('ago').textContent = { in: 'Zaloguj', reset: 'Wyślij link', new: 'Zapisz hasło', me: '' }[m];
      $('fg').textContent = m === 'in' ? 'Nie pamiętam hasła' : 'Wróć do logowania';
      $('am').textContent = !sb ? 'Nie można połączyć się z bazą. Sprawdź internet i odśwież stronę.'
        : note || (logged ? 'Zalogowano jako ' + email : rejected ? 'To konto nie ma uprawnień administratora.' : '');
    };
    const current = async note => {
      const yes = sb && await isAdmin();
      if (yes) email = (await session()).user.email;
      show(yes ? 'me' : 'in', note);
    };
    window.mountAuth = slot => {
      if (slot.contains(d)) return;
      slot.replaceChildren(d); d.hidden = false;
      if (mode !== 'new') current();
    };
    $('fg').onclick = () => show(mode === 'in' ? 'reset' : 'in');
    $('out').onclick = async () => {
      $('out').disabled = true;
      let failed = null;
      try { failed = (await sb.auth.signOut()).error; } catch (e) { failed = e; }
      $('out').disabled = false;
      if (failed) $('am').textContent = polish(failed);
    };
    $('af').onsubmit = async e => {
      e.preventDefault();
      if (!sb) return;
      const mail = $('ae').value.trim(), password = $('ap').value;
      $('ago').disabled = true; $('am').textContent = 'Chwileczkę…';
      try {
        if (mode === 'in') {
          ok(await sb.auth.signInWithPassword({ email: mail, password }));
          admin = null; rejected = false;
          if (await isAdmin()) location.reload(); else await current();
        } else if (mode === 'reset') {
          ok(await sb.auth.resetPasswordForEmail(mail, { redirectTo: location.origin + location.pathname }));
          $('am').textContent = 'Jeśli to konto istnieje, wysłaliśmy link na e-mail.';
        } else {
          ok(await sb.auth.updateUser({ password }));
          $('ap').value = '';
          await current('Hasło zmienione.');
          if (!startedAdmin) setTimeout(() => location.reload(), 1500);
        }
      } catch (err) { $('am').textContent = err.message; }
      $('ago').disabled = false;
    };
    if (sb) sb.auth.onAuthStateChange(event => setTimeout(() => {
      if (event === 'PASSWORD_RECOVERY') { location.hash = 'konto'; show('new'); }
      // sesja się skończyła: wracamy do strony i listy gościa
      if (event === 'SIGNED_OUT' && startedAdmin) {
        try {
          const list = JSON.parse(localStorage.getItem('zakupy-admin')) || [];
          const gone = JSON.parse(localStorage.getItem('zakupy-admin-usuniete')) || [];
          // wszystko jest już w bazie, więc kopię z tego urządzenia można usunąć
          if (!list.some(x => x.local) && !gone.length) { localStorage.removeItem('zakupy-admin'); localStorage.removeItem('zakupy-admin-usuniete'); }
        } catch (e) {}
        location.reload();
      }
    }, 0));
  });
})();
