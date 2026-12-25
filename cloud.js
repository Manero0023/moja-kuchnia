// Logowanie administratora i baza danych (Supabase). Odwiedzający tylko czytają przepisy.
(() => {
  const C = window.CONFIG || {};
  const ready = window.supabase && /^https:/.test(C.url || '');
  const startHash = location.hash; // biblioteka może wyczyścić adres, zanim strona się wczyta
  // Strona otwarta w ramce innej witryny (GitHub Pages nie pozwala tego zabronić nagłówkiem): przepisy
  // da się czytać, ale logowanie i panel właściciela nie startują, a zapisana sesja nie jest używana.
  const framed = window.top !== window.self;
  // Baza może przyjąć połączenie i nigdy nie odpowiedzieć. Po tym czasie przerywamy, żeby dało się spróbować ponownie.
  const limited = (url, o = {}) => {
    const stop = new AbortController(), path = String(url && url.url || url);
    setTimeout(() => stop.abort(), path.includes('/storage/') ? 90000 : path.includes('/auth/') ? 30000 : 15000);
    if (o.signal) { if (o.signal.aborted) stop.abort(); else o.signal.addEventListener('abort', () => stop.abort(), { once: true }); }
    return fetch(url, { ...o, signal: stop.signal });
  };
  const sb = ready ? window.supabase.createClient(C.url, C.key, { global: { fetch: limited },
    ...(framed ? { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } } : {}) }) : null;
  // Zdarzenia logowania mogą przyjść przed wczytaniem strony (np. link do zmiany hasła): czekają w kolejce.
  const early = [];
  let onAuth = event => early.push(event);
  if (sb && !framed) sb.auth.onAuthStateChange(event => onAuth(event));
  // Komunikat gotowy do pokazania: polish() już go nie zmienia.
  const said = text => Object.assign(new Error(text), { polish: true });
  const ok = r => { if (r.error) throw said(polish(r.error)); return r.data; };
  const mem = {
    get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set(k, v) { try { localStorage.setItem(k, v); return localStorage.getItem(k) === v; } catch (e) { return false; } },
    del(k) { try { localStorage.removeItem(k); } catch (e) {} }
  };

  // Która lista zakupów jest widoczna. Sam token nie wystarcza: musi należeć do konta,
  // które baza wcześniej potwierdziła jako administratora (OWNER). To tylko wybór listy na tym
  // urządzeniu. O uprawnieniach zawsze decyduje baza (RLS).
  const KEY = ready ? 'sb-' + new URL(C.url).hostname.split('.')[0] + '-auth-token' : '';
  const OWNER = 'zakupy-admin-id';
  const uidOf = token => { try { return JSON.parse(token).user.id || null; } catch (e) { return null; } };
  const startUid = KEY && !framed ? uidOf(mem.get(KEY)) : null;
  const startedAdmin = !!startUid && startUid === mem.get(OWNER);
  // link do zmiany hasła: najpierw formularz nowego hasła, dopiero potem przeładowanie
  const recovering = /[#&]type=recovery\b/.test(startHash);
  window.shopOwner = () => startedAdmin ? 'admin' : 'guest';
  if (!framed && !startUid && !mem.get('zakupy-wersja')) mem.set('zakupy-wersja', '2');

  // Otwarty formularz przepisu może mieć niezapisany tekst: przeładowanie czeka na jego zamknięcie.
  function reload(before) {
    // Bez internetu przeładowanie pokazałoby stronę błędu przeglądarki, więc czeka na połączenie.
    const go = () => {
      if (!navigator.onLine) return addEventListener('online', go, { once: true });
      location.reload();
    };
    // Sprzątanie na samym końcu: spóźniona odpowiedź bazy mogłaby jeszcze zapisać listę. Działa też przy zamknięciu karty.
    if (before) addEventListener('pagehide', before);
    const form = document.getElementById('edit');
    if (form && form.open) form.addEventListener('close', go, { once: true }); else go();
  }
  // Baza potwierdziła administratora: jego lista dostaje własny klucz. Zwraca true, gdy trzeba przeładować stronę.
  function claim(uid) {
    if (startedAdmin && uid === startUid) return false;
    const old = mem.get(OWNER);
    for (const k of ['', '-usuniete']) {
      // lista poprzedniego administratora nie trafia na nowe konto, ale nie ginie
      const v = mem.get('zakupy-admin' + k);
      if (old && old !== uid && v !== null && mem.set('zakupy-admin-' + old + k, v)) mem.del('zakupy-admin' + k);
      // jednorazowo po aktualizacji ze starej wersji: wspólna lista należała do administratora
      const w = mem.get('zakupy' + k);
      if (!mem.get('zakupy-wersja') && w !== null && mem.set('zakupy-admin' + k, w)) mem.del('zakupy' + k);
    }
    mem.set('zakupy-wersja', '2');
    return mem.set(OWNER, uid);
  }
  // logowanie, wylogowanie albo zmiana konta w innej karcie: przeładuj, żeby pokazać właściwą listę
  addEventListener('storage', e => { if (KEY && !framed && e.key === KEY && uidOf(e.newValue) !== startUid) reload(); });
  const session = async () => {
    if (!sb) return null;
    const r = await sb.auth.getSession();
    if (r.error && !r.data.session && mem.get(KEY)) throw r.error; // np. brak internetu przy odnawianiu sesji
    return r.data.session;
  };

  function polish(e) {
    if (e && e.polish) return e.message;
    const m = String(e && e.message || e), code = String(e && e.code || ''), status = +(e && (e.status || e.statusCode)) || 0;
    const is = re => re.test(m) || re.test(code);
    if (is(/invalid login|invalid_credentials/i)) return 'Zły e-mail lub hasło.';
    if (is(/not confirmed|email_not_confirmed/i)) return 'Ten adres e-mail nie został potwierdzony.';
    if (is(/rate.?limit|too many|security purposes/i) || status === 429) return 'Za dużo prób. Spróbuj za kilka minut.';
    if (is(/link is invalid|otp_expired|has expired/i)) return 'Ten link wygasł albo został już użyty. Poproś o nowy.';
    if (is(/banned/i)) return 'To konto jest zablokowane.';
    if (is(/signups? not allowed|signup_disabled|disabled/i)) return 'Ta metoda logowania jest wyłączona.';
    if (is(/email.*invalid|invalid.*email|validate email/i)) return 'Podaj poprawny adres e-mail.';
    if (is(/different from the old|same_password/i)) return 'Nowe hasło musi być inne niż poprzednie.';
    if (is(/reauthentication|current password/i)) return 'Zaloguj się ponownie, aby zmienić hasło.';
    if (is(/password/i)) return 'Hasło jest zbyt słabe. Użyj co najmniej 8 znaków.';
    if (is(/session.*(missing|not.?found)|refresh.?token/i)) return 'Sesja wygasła. Zaloguj się ponownie.';
    if (is(/row-level security|jwt|not authorized|unauthorized|permission denied|42501/i)) return 'Brak uprawnień. Zaloguj się ponownie.';
    if (is(/abort/i)) return 'Baza nie odpowiada. Spróbuj ponownie za chwilę.';
    if (is(/fetch|network|load failed|timed? ?out/i)) return 'Brak połączenia. Sprawdź internet.';
    if (is(/mime type/i)) return 'Ten rodzaj pliku nie jest obsługiwany. Wybierz zdjęcie JPG, PNG, WebP lub GIF.';
    if (is(/maximum allowed size|too large/i) || status === 413) return 'Plik jest za duży. Zdjęcie może mieć najwyżej 5 MB.';
    if (code === 'P0001') return m; // komunikat napisany po polsku w bazie (limit listy)
    if (code === '23514') return 'Wpis jest za długi.';
    console.error('Moja kuchnia:', e);
    return status >= 500 ? 'Serwer chwilowo nie odpowiada. Spróbuj za kilka minut.' : 'Coś poszło nie tak. Spróbuj ponownie.';
  }
  window.polish = polish;

  // Jedno konto administratora. Inne konto jest od razu wylogowywane.
  // Wynik dotyczy konkretnego konta. Gdy nie da się sprawdzić (np. brak internetu), rzuca błąd.
  let known = null, rejected = false, asking = null;
  const isAdmin = () => asking = asking || checkAdmin().finally(() => { asking = null; });
  async function checkAdmin() {
    const s = await session();
    if (!s) return false;
    const uid = s.user.id;
    if (known && known.uid === uid) return known.yes;
    const yes = !!ok(await sb.from('admins').select('user_id').eq('user_id', uid).maybeSingle());
    known = { uid, yes };
    if (!yes) { rejected = true; await sb.auth.signOut({ scope: 'local' }); }
    else if (claim(uid) && !recovering) reload();
    return yes;
  }

  const version = (q, id, rev) => rev ? q.eq('id', id).eq('data->>rev', rev) : q.eq('id', id).is('data->>rev', null);
  // Kolekcja w tym samym kształcie, którego używa strona.
  const cache = {}, COPY = 'przepisy-kopia';
  // owner: lista zakupów jest zawsze zawężona do jednego konta (baza pilnuje tego niezależnie)
  function collection(table, owner) {
    const key = table + (owner || '');
    if (cache[key]) return cache[key];
    const mine = q => owner ? q.eq('user_id', owner) : q;
    let notify, fail, seq = 0, timer, shown = false;
    // Przepisy zapamiętane na tym urządzeniu: tylko na start strony, gdy baza nie odpowiada.
    const give = (rows, fromCache) => { shown = true; notify({ docs: rows.map(r => ({ id: r.id, data: () => r.data })), metadata: { fromCache } }); };
    const fromMemory = () => {
      if (table !== 'recipes' || shown || !notify) return;
      try { const rows = JSON.parse(mem.get(COPY)); if (Array.isArray(rows) && rows.length) give(rows, true); } catch (e) {}
    };
    const load = async () => {
      if (!notify) return;
      const n = ++seq;
      try {
        const rows = ok(await mine(sb.from(table).select('id,data')));
        if (n !== seq) return;
        give(rows, false);
        if (table === 'recipes') mem.set(COPY, JSON.stringify(rows));
      } catch (e) { if (n === seq) { fromMemory(); if (fail) fail(e); } }
    };
    // przepisy odświeżamy od razu, listę zakupów raz po serii zapisów
    const changed = () => { seq++; if (table === 'recipes') return load(); clearTimeout(timer); timer = setTimeout(load, 300); };
    document.addEventListener('visibilitychange', () => { if (!document.hidden) load(); });
    addEventListener('online', load);
    return (cache[key] = {
      onSnapshot(f, onError) { notify = f; fail = onError; load(); if (navigator.onLine) setTimeout(fromMemory, 2500); else fromMemory(); },
      doc: id => ({
        set: async data => { seq++; ok(await sb.from(table).upsert(owner ? { user_id: owner, id, data } : { id, data })); await changed(); },
        // zmienia tylko istniejący wiersz; false, gdy usunięto go na innym urządzeniu
        change: async data => {
          seq++;
          const done = ok(await mine(sb.from(table).update({ data }).eq('id', id)).select('id'));
          await changed(); return done.length > 0;
        },
        // Zapis przepisu bez nadpisania cudzych zmian. rev to znacznik wersji w samych danych przepisu,
        // więc tabela zostaje bez zmian. Przepisy zapisane wcześniej go nie mają.
        read: async () => { const r = ok(await sb.from(table).select('data').eq('id', id).maybeSingle()); return r && r.data; },
        refresh: load,
        create: async data => {
          const r = await sb.from(table).insert({ id, data });
          if (r.error && r.error.code === '23505') return false; // taki przepis już jest
          ok(r); await changed(); return true;
        },
        // zapisuje tylko wtedy, gdy w bazie nadal jest wersja rev
        replace: async (data, rev) => {
          const done = ok(await version(sb.from(table).update({ data }), id, rev).select('id'));
          await changed(); return done.length > 0;
        },
        // usuwa tylko wersję rev; false, gdy w bazie jest już inna albo reguły nie pozwalają usunąć
        remove: async rev => {
          const gone = ok(await version(sb.from(table).delete(), id, rev).select('id'));
          await changed(); return gone.length > 0;
        },
        delete: async () => {
          seq++;
          ok(await mine(sb.from(table).delete().eq('id', id)));
          await changed();
        }
      })
    });
  }

  const db = sb && {
    collection: path => {
      if (path === 'recipes') return collection('recipes');
      const m = /^data\/users\/([0-9a-f-]{36})\/lists\/zakupy$/.exec(path);
      if (!m) throw new Error('Nieznana kolekcja: ' + path);
      return collection('shopping', m[1]);
    },
    doc: path => collection('recipes').doc(path.split('/')[1])
  };

  // Zdjęcia: o rodzaju pliku decyduje jego zawartość, nie nazwa ani deklarowany typ.
  // Te same typy i limit ustawia w Supabase Storage migracja_jeden_admin.sql.
  const EXT = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif' }, MAX = 5242880;
  async function photoType(file) {
    const b = new Uint8Array(await file.slice(0, 12).arrayBuffer()), t = String.fromCharCode(...b);
    if (t.startsWith('\xff\xd8\xff')) return 'image/jpeg';
    if (t.startsWith('\x89PNG\r\n\x1a\n')) return 'image/png';
    if (/^GIF8[79]a/.test(t)) return 'image/gif';
    if (t.startsWith('RIFF') && t.slice(8) === 'WEBP') return 'image/webp';
    return '';
  }
  window.photoType = photoType;
  const assets = {
    async upload(file) {
      const type = await photoType(file);
      if (!type || file.type !== type) throw said('Ten rodzaj pliku nie jest obsługiwany. Wybierz zdjęcie JPG, PNG, WebP lub GIF.');
      if (file.size > MAX) throw said('Plik jest za duży. Zdjęcie może mieć najwyżej 5 MB.');
      const name = crypto.randomUUID() + '.' + EXT[type];
      ok(await sb.storage.from('photos').upload(name, file, { contentType: type, cacheControl: '31536000' }));
      return { id: name };
    },
    // celowo brak usuwania: pliki zdjęć zostają w magazynie
    // wszystkie przepisy prosto z bazy, do kopii; porcjami, bo baza zwraca najwyżej 1000 wierszy naraz
    async rows() {
      const out = [];
      for (;;) {
        const part = ok(await sb.from('recipes').select('id,data').order('id').range(out.length, out.length + 499));
        out.push(...part);
        if (!part.length) return out;
      }
    }
  };
  window.photoUrl = id => sb ? sb.storage.from('photos').getPublicUrl(id).data.publicUrl : '';

  window.claude = {
    async use(name) {
      if (!sb) return null;
      if (name === 'db') return db;
      if (framed) return null; // bez konta, listy właściciela i panelu
      if (name === 'user') return { id: async () => (await isAdmin()) ? (await session()).user.id : null };
      if (name === 'assets') return (await isAdmin()) ? assets : null;
      return null;
    }
  };

  if (framed) {
    window.mountAuth = slot => {
      const h = document.createElement('h2'), p = document.createElement('p'), a = document.createElement('a');
      h.textContent = 'Logowanie wyłączone';
      p.textContent = 'Strona jest otwarta wewnątrz innej witryny. Ze względów bezpieczeństwa logowanie działa tylko w osobnej karcie.';
      a.textContent = 'Otwórz stronę w nowej karcie';
      a.href = location.origin + location.pathname + '#konto'; a.target = '_blank'; a.rel = 'noopener'; a.style.color = 'inherit';
      slot.replaceChildren(h, p, a);
    };
    return;
  }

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
    let mode = 'in', email = '', linkError = false;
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
    // Wylogowanie bez odpowiedzi serwera: informacja ma przetrwać przeładowanie strony.
    const LEFT = 'wylogowano-lokalnie';
    const leftNote = () => { try { return sessionStorage.getItem(LEFT) ? 'Wylogowano na tym urządzeniu. Serwer nie odpowiedział, więc konto może być nadal zalogowane na innych urządzeniach.' : ''; } catch (e) { return ''; } };
    const setLeft = on => { try { if (on) sessionStorage.setItem(LEFT, '1'); else sessionStorage.removeItem(LEFT); } catch (e) {} };
    const current = async note => {
      try {
        const yes = sb && await isAdmin();
        if (yes) email = (await session()).user.email;
        if (yes) setLeft(false);
        show(yes ? 'me' : 'in', note || (yes || rejected ? '' : leftNote()));
      } catch (e) { show('in', 'Nie udało się sprawdzić konta. ' + polish(e)); }
    };
    window.mountAuth = slot => {
      if (slot.contains(d)) return;
      slot.replaceChildren(d); d.hidden = false;
      if (mode === 'new' || linkError) return;
      current();
    };
    $('fg').onclick = () => show(mode === 'in' ? 'reset' : 'in');
    $('out').onclick = async () => {
      $('out').disabled = true; $('am').textContent = 'Chwileczkę…';
      let failed = null;
      try { failed = (await sb.auth.signOut()).error; } catch (e) { failed = e; }
      if (failed) {
        // serwer nie odpowiada: usuwamy sesję przynajmniej z tego urządzenia
        setLeft(true);
        try { await sb.auth.signOut({ scope: 'local' }); } catch (e) {}
        if (mem.get(KEY)) { setLeft(false); $('am').textContent = polish(failed); }
        else show('in', leftNote() + (navigator.onLine ? '' : ' Strona odświeży się, gdy wróci internet.'));
      }
      $('out').disabled = false;
    };
    $('af').onsubmit = async e => {
      e.preventDefault();
      if (!sb) return;
      const mail = $('ae').value.trim(), password = $('ap').value;
      $('ago').disabled = true; $('am').textContent = 'Chwileczkę…';
      try {
        if (mode === 'in') {
          ok(await sb.auth.signInWithPassword({ email: mail, password }));
          known = null; rejected = false; $('ap').value = '';
          await current(); // administratora isAdmin() przeładowuje na jego listę
        } else if (mode === 'reset') {
          ok(await sb.auth.resetPasswordForEmail(mail, { redirectTo: location.origin + location.pathname }));
          $('am').textContent = 'Jeśli to konto istnieje, wysłaliśmy link na e-mail.';
        } else {
          ok(await sb.auth.updateUser({ password }));
          $('ap').value = '';
          await current('Hasło zmienione.');
          if (!startedAdmin) setTimeout(() => location.reload(), 1500);
        }
      } catch (err) { $('am').textContent = polish(err); }
      $('ago').disabled = false;
    };
    // nieudany link z e-maila wraca z opisem błędu w adresie
    const back = new URLSearchParams(startHash.slice(1));
    if (back.has('error_description') || back.has('error_code')) {
      linkError = true;
      location.hash = 'konto';
      show('in', polish({ message: back.get('error_description') || '', code: back.get('error_code') || '' }));
    }
    onAuth = event => setTimeout(() => {
      if (event === 'PASSWORD_RECOVERY') { location.hash = 'konto'; show('new'); }
      // sesja się skończyła: wracamy do strony i listy gościa
      if (event === 'SIGNED_OUT' && startedAdmin) reload(() => {
        try {
          const list = JSON.parse(localStorage.getItem('zakupy-admin')) || [];
          const gone = JSON.parse(localStorage.getItem('zakupy-admin-usuniete')) || [];
          // wszystko jest już w bazie, więc kopię z tego urządzenia można usunąć
          if (!list.some(x => x.local) && !gone.length) { localStorage.removeItem('zakupy-admin'); localStorage.removeItem('zakupy-admin-usuniete'); }
        } catch (e) {}
      });
    }, 0);
    early.splice(0).forEach(onAuth);
  });
})();
