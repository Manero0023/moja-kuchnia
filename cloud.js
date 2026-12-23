// Logowanie i baza danych (Supabase).
(() => {
  const C = window.CONFIG || {};
  const ready = window.supabase && /^https:/.test(C.url || '');
  const sb = ready ? window.supabase.createClient(C.url, C.key) : null;
  const ok = r => { if (r.error) throw r.error; return r.data; };
  const session = async () => sb ? (await sb.auth.getSession()).data.session : null;
  const uid = async () => (await session())?.user.id || null;
  const listeners = [];

  // Kolekcja w tym samym kształcie, którego używa strona.
  function collection(table) {
    let notify, fail;
    const load = async () => {
      if (!notify) return;
      try {
        const rows = ok(await sb.from(table).select('id,data'));
        notify({ docs: rows.map(r => ({ id: r.id, data: () => r.data })), metadata: { fromCache: false } });
      } catch (e) { fail && fail(e); }
    };
    listeners.push(load);
    return {
      onSnapshot(f, onError) { notify = f; fail = onError; load(); },
      doc: id => ({
        set: async data => { ok(await sb.from(table).upsert({ id, data })); await load(); },
        delete: async () => { ok(await sb.from(table).delete().eq('id', id)); await load(); }
      })
    };
  }
  document.addEventListener('visibilitychange', () => { if (!document.hidden) listeners.forEach(f => f()); });

  const db = sb && {
    collection: path => collection(path === 'recipes' ? 'recipes' : 'shopping'),
    doc: path => collection('recipes').doc(path.split('/')[1])
  };
  // po zapisie przepisu odśwież listę
  if (db) {
    let recipes;
    const make = db.collection;
    db.collection = path => path === 'recipes' ? (recipes = recipes || make(path)) : make(path);
    db.doc = path => db.collection('recipes').doc(path.split('/')[1]);
  }

  const assets = {
    async upload(file) {
      const name = crypto.randomUUID() + '.' + (file.name.split('.').pop() || 'jpg').toLowerCase();
      ok(await sb.storage.from('photos').upload(name, file, { contentType: file.type }));
      return { id: name };
    }
  };
  window.photoUrl = id => sb ? sb.storage.from('photos').getPublicUrl(id).data.publicUrl : '';

  async function isAdmin() {
    const id = await uid();
    if (!id) return false;
    const r = await sb.from('admins').select('user_id').eq('user_id', id).maybeSingle();
    return !!r.data;
  }

  window.claude = {
    async use(name) {
      if (!sb) return null;
      if (name === 'db') return db;
      if (name === 'user') return { id: uid };
      if (name === 'assets') return (await isAdmin()) ? assets : null;
      return null;
    }
  };

  document.addEventListener('DOMContentLoaded', () => {
    const d = document.createElement('div');
    d.id = 'auth'; d.hidden = true;
    d.innerHTML = `
      <h2 id="at">Konto</h2>
      <form id="af">
        <label id="le">E-mail<input id="ae" type="email" autocomplete="email"></label>
        <label id="lp">Hasło (min. 8 znaków)<input id="ap" type="password" minlength="8"></label>
        <p id="info"><small>Zapisujemy tylko Twój e-mail i listę zakupów. Konto możesz w każdej chwili usunąć. <button type="button" onclick="document.getElementById('priv').showModal()">Polityka prywatności</button></small></p>
        <div class="row"><button class="on" id="ago"></button></div>
      </form>
      <p id="am" role="status"></p>
      <div class="row" id="links"><button type="button" id="sw"></button><button type="button" id="fg">Nie pamiętam hasła</button></div>
      <div class="row" id="me"><button type="button" id="out">Wyloguj</button><button type="button" id="rm">Usuń konto</button></div>`;
    document.body.append(d);
    const $ = id => document.getElementById(id);
    let mode = 'in';
    const show = async m => {
      mode = m;
      const s = await session();
      const logged = m === 'me';
      $('at').textContent = { in: 'Logowanie właściciela', up: 'Załóż konto', reset: 'Odzyskaj hasło', new: 'Ustaw nowe hasło', me: 'Twoje konto' }[m];
      $('af').hidden = logged;
      $('me').hidden = !logged;
      $('links').hidden = logged || m === 'new';
      $('sw').hidden = true; $('rm').hidden = true; // rejestracja wyłączona, konto ma tylko właściciel
      $('le').hidden = m === 'new';
      $('lp').hidden = m === 'reset';
      $('info').hidden = m !== 'up';
      $('ae').required = m !== 'new';
      $('ap').required = m !== 'reset';
      $('ap').autocomplete = m === 'in' ? 'current-password' : 'new-password';
      $('ago').textContent = { in: 'Zaloguj', up: 'Załóż konto', reset: 'Wyślij link', new: 'Zapisz hasło', me: '' }[m];
      $('sw').textContent = m === 'in' ? 'Załóż konto' : 'Mam już konto';
      $('fg').hidden = m !== 'in';
      $('am').textContent = !sb ? 'Strona nie jest jeszcze połączona z bazą. Uzupełnij plik config.js.' : logged ? 'Zalogowano jako ' + s.user.email : '';
    };
    const leave = () => { try { localStorage.removeItem('zakupy'); } catch (e) {} location.reload(); };

    window.mountAuth = async slot => {
      if (slot.contains(d)) return;
      slot.replaceChildren(d); d.hidden = false;
      const s = await session();
      if (mode !== 'new') show(s ? 'me' : 'in');
    };
    $('sw').onclick = () => show(mode === 'in' ? 'up' : 'in');
    $('fg').onclick = () => show('reset');
    $('out').onclick = async () => { await sb.auth.signOut(); leave(); };
    $('rm').onclick = async () => {
      if (!$('rm').dataset.y) { $('rm').dataset.y = 1; $('rm').textContent = 'Kliknij ponownie, aby usunąć konto'; return; }
      const r = await sb.rpc('delete_me');
      if (r.error) { $('am').textContent = 'Nie udało się usunąć konta.'; return; }
      await sb.auth.signOut({ scope: 'local' }); leave();
    };
    $('af').onsubmit = async e => {
      e.preventDefault();
      if (!sb) return;
      const email = $('ae').value.trim(), password = $('ap').value, back = location.origin + location.pathname;
      $('ago').disabled = true; $('am').textContent = 'Chwileczkę…';
      try {
        if (mode === 'in') { ok(await sb.auth.signInWithPassword({ email, password })); location.reload(); }
        else if (mode === 'up') {
          const data = ok(await sb.auth.signUp({ email, password, options: { emailRedirectTo: back } }));
          if (data.session) location.reload(); else $('am').textContent = 'Sprawdź pocztę i kliknij link, aby potwierdzić konto.';
        }
        else if (mode === 'reset') { ok(await sb.auth.resetPasswordForEmail(email, { redirectTo: back })); $('am').textContent = 'Jeśli to konto istnieje, wysłaliśmy link na e-mail.'; }
        else { ok(await sb.auth.updateUser({ password })); $('am').textContent = 'Hasło zmienione.'; }
      } catch (err) {
        $('am').textContent = /invalid login/i.test(err.message) ? 'Zły e-mail lub hasło.' : 'Nie udało się: ' + err.message;
      }
      $('ago').disabled = false;
    };
    if (sb) sb.auth.onAuthStateChange(event => { if (event === 'PASSWORD_RECOVERY') setTimeout(() => { mode = 'new'; location.hash = 'konto'; show('new'); }, 0); });
  });
})();
