// Kopia przepisów i zdjęć w jednym pliku ZIP, składana w przeglądarce. Niczego nie zmienia w bazie.
(() => {
  const TABLE = Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xEDB88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
  const crc32 = bytes => { let c = -1; for (let i = 0; i < bytes.length; i++) c = TABLE[(c ^ bytes[i]) & 255] ^ (c >>> 8); return (c ^ -1) >>> 0; };

  // ZIP bez kompresji: zdjęcia są już skompresowane. Pliki trzymamy jako Blob, żeby nie zajmowały pamięci strony.
  function zipper(now) {
    const parts = [], list = [];
    let at = 0;
    const time = now.getHours() << 11 | now.getMinutes() << 5 | now.getSeconds() >> 1;
    const day = now.getFullYear() - 1980 << 9 | now.getMonth() + 1 << 5 | now.getDate();
    // wspólne pola obu nagłówków: wersja, nazwy w UTF-8, bez kompresji, czas, suma, rozmiar
    const fields = (v, i, f) => {
      [20, 0x800, 0, time, day].forEach((x, k) => v.setUint16(i + 2 * k, x, true));
      [f.crc, f.size, f.size].forEach((x, k) => v.setUint32(i + 10 + 4 * k, x, true));
      v.setUint16(i + 22, f.name.length, true);
    };
    return {
      async add(name, blob) {
        const f = { name: new TextEncoder().encode(name), crc: crc32(new Uint8Array(await blob.arrayBuffer())), size: blob.size, at };
        const v = new DataView(new ArrayBuffer(30));
        v.setUint32(0, 0x04034b50, true); fields(v, 4, f);
        parts.push(v.buffer, f.name, blob); list.push(f);
        at += 30 + f.name.length + f.size;
      },
      end() {
        const start = at;
        for (const f of list) {
          const v = new DataView(new ArrayBuffer(46));
          v.setUint32(0, 0x02014b50, true); v.setUint16(4, 20, true); fields(v, 6, f); v.setUint32(42, f.at, true);
          parts.push(v.buffer, f.name); at += 46 + f.name.length;
        }
        const v = new DataView(new ArrayBuffer(22));
        v.setUint32(0, 0x06054b50, true); v.setUint16(8, list.length, true); v.setUint16(10, list.length, true);
        v.setUint32(12, at - start, true); v.setUint32(16, start, true);
        return new Blob([...parts, v.buffer], { type: 'application/zip' });
      }
    };
  }

  // Zwraca zdjęcie albo null, gdy nie ma go w magazynie. Przy kłopotach z siecią próbuje trzy razy, potem rzuca błąd.
  async function photo(name) {
    for (let go = 1; ; go++) {
      const stop = new AbortController(), t = setTimeout(() => stop.abort(), 60000);
      try {
        // reload: zdjęcie zapamiętane przez stronę mogło zostać pobrane bez zgody na odczyt z kodu
        const r = await fetch(window.photoUrl(name), { signal: stop.signal, cache: 'reload' });
        if (r.ok) return await r.blob();
        if (r.status < 500 && r.status !== 429 && r.status !== 408) return null;
        throw Object.assign(new Error('Zdjęcie: ' + r.status), { status: r.status });
      } catch (e) {
        if (go === 3) throw e;
      } finally { clearTimeout(t); }
      await new Promise(ok => setTimeout(ok, 1000 * go));
    }
  }

  const sql = rows => '-- Dodaje tylko przepisy, których nie ma w bazie. Istniejących nie zmienia.\ninsert into public.recipes(id,data) values\n' +
    rows.map(r => '(' + [r.id, JSON.stringify(r.data)].map(x => "'" + String(x).replace(/'/g, "''") + "'").join(',') + '::jsonb)').join(',\n') +
    '\non conflict (id) do nothing;\n';

  const guide = (date, rows, photos, lost) => `Kopia przepisów „Moja kuchnia”, ${date}

Przepisy: ${rows}. Zdjęcia: ${photos}.
${lost.length ? 'Tych zdjęć nie było w magazynie, więc nie ma ich w kopii:\n' + lost.map(x => '- ' + x).join('\n') + '\n' : ''}
Kopia nie zawiera listy zakupów, kont ani zdjęć, których nie używa żaden przepis.

PLIKI
- przepisy.json: dokładne dane z bazy
- zdjecia: oryginalne pliki pod nazwami z bazy
- odtworz-brakujace.sql: dodaje usunięte przepisy, istniejących nie zmienia

JAK ODTWORZYĆ USUNIĘTY PRZEPIS
1. Otwórz Supabase, SQL Editor, nowe zapytanie.
2. Wklej całą zawartość pliku odtworz-brakujace.sql i kliknij Run.
3. Odśwież stronę.
Wrócą wszystkie przepisy z tej kopii, których nie ma teraz w bazie.

JAK ODTWORZYĆ ZDJĘCIE
Supabase, Storage, photos, Upload file. Nie zmieniaj nazwy pliku, bo przepis odwołuje się do niej. Wgraj pliki bez folderu.
`.replace(/\n/g, '\r\n'); // dla Notatnika w Windows

  // rows: [{ id, data }] prosto z bazy; tell(gotowe, wszystkie) informuje o postępie
  window.recipesBackup = async (rows, tell) => {
    const now = new Date(), two = n => String(n).padStart(2, '0'), date = [now.getFullYear(), two(now.getMonth() + 1), two(now.getDate())].join('-');
    const zip = zipper(now), text = t => new Blob([t]), lost = [], used = new Map();
    for (const { data } of rows) if (data && data.img) used.set(String(data.img), [...used.get(String(data.img)) || [], data.name || 'Bez nazwy']);
    const queue = [...used.keys()], all = queue.length;
    let done = 0, bytes = 0, broken = false;
    const worker = async () => {
      while (queue.length && !broken) {
        const name = queue.shift();
        try {
          const b = /^[\w-][\w.-]*$/.test(name) ? await photo(name) : null;
          if (b) { await zip.add('zdjecia/' + name, b); bytes += b.size; } else lost.push(used.get(name).join(', '));
        } catch (e) { broken = true; throw e; }
        tell(++done, all);
      }
    };
    tell(0, all);
    await Promise.all([worker(), worker(), worker(), worker()]);
    await zip.add('przepisy.json', text(JSON.stringify(rows, null, 1)));
    await zip.add('odtworz-brakujace.sql', text(sql(rows)));
    await zip.add('INSTRUKCJA.txt', text('\ufeff' + guide(date, rows.length, all - lost.length, lost)));
    return { file: zip.end(), name: 'kopia-moja-kuchnia-' + date + '.zip', photos: all - lost.length, lost };
  };
})();
