{
  const $ = (id) => document.getElementById(id);
  const P = window.CardParser;
  const HKEY = 'tc_historial_v1';
  let worker = null, workerReady = null, apellidoManual = false, current = null;

  // ---------- Pantallas ----------
  function show(id) {
    for (const s of ['home', 'busy', 'review']) $(s).classList.toggle('hidden', s !== id);
    $('toast').classList.add('hidden');
    window.scrollTo(0, 0);
  }
  function toast(msg, ms = 3200) {
    const t = $('toast'); t.textContent = msg; t.classList.remove('hidden');
    clearTimeout(toast._t); toast._t = setTimeout(() => t.classList.add('hidden'), ms);
  }

  // ---------- OCR ----------
  function abs(p) { return new URL(p, location.href).href; }
  function getWorker(onProgress) {
    if (!workerReady) {
      workerReady = Tesseract.createWorker('spa+eng', 1, {
        workerPath: abs('vendor/worker.min.js'),
        corePath: abs('vendor/'),
        langPath: abs('lang'),
        gzip: true,
        logger: (m) => { if (getWorker.cb) getWorker.cb(m); }
      }).then(async (w) => {
        await w.setParameters({ preserve_interword_spaces: '1', user_defined_dpi: '300' });
        worker = w; return w;
      }).catch((e) => { workerReady = null; throw e; });
    }
    getWorker.cb = onProgress;
    return workerReady;
  }

  async function loadBitmap(file) {
    try { return await createImageBitmap(file, { imageOrientation: 'from-image' }); }
    catch (e) {
      const url = URL.createObjectURL(file);
      const img = new Image(); img.src = url; await img.decode(); return img;
    }
  }

  // Redimensiona, pasa a gris y estira el contraste
  function prepare(bmp) {
    const W0 = bmp.width, H0 = bmp.height, max = 2200;
    const k = Math.min(1, max / Math.max(W0, H0));
    const W = Math.round(W0 * k), H = Math.round(H0 * k);
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const g = c.getContext('2d', { willReadFrequently: true });
    g.drawImage(bmp, 0, 0, W, H);
    const d = g.getImageData(0, 0, W, H), px = d.data, hist = new Uint32Array(256);
    for (let i = 0; i < px.length; i += 4) {
      const y = (px[i] * 299 + px[i + 1] * 587 + px[i + 2] * 114) / 1000 | 0;
      px[i] = y; hist[y]++;
    }
    const n = W * H; let lo = 0, hi = 255, acc = 0;
    for (let v = 0; v < 256; v++) { acc += hist[v]; if (acc > n * 0.02) { lo = v; break; } }
    acc = 0;
    for (let v = 255; v >= 0; v--) { acc += hist[v]; if (acc > n * 0.02) { hi = v; break; } }
    const span = Math.max(30, hi - lo);
    for (let i = 0; i < px.length; i += 4) {
      const y = Math.max(0, Math.min(255, (px[i] - lo) * 255 / span));
      px[i] = px[i + 1] = px[i + 2] = y;
    }
    g.putImageData(d, 0, 0);
    return c;
  }

  function linesFrom(data) {
    const out = [];
    for (const b of data.blocks || []) for (const p of b.paragraphs || []) for (const l of p.lines || []) {
      const t = (l.text || '').trim();
      if (t && (l.confidence == null || l.confidence > 25)) out.push({ text: t, height: l.bbox ? l.bbox.y1 - l.bbox.y0 : 0 });
    }
    if (!out.length) (data.text || '').split('\n').forEach((t) => out.push({ text: t, height: 0 }));
    return out;
  }

  async function handleFile(file) {
    if (!file) return;
    show('busy');
    $('shot').src = URL.createObjectURL(file);
    const bar = $('bar'), st = $('status');
    bar.style.width = '4%'; st.textContent = 'Preparando la foto…';
    try {
      const bmp = await loadBitmap(file);
      const canvas = prepare(bmp);
      st.textContent = worker ? 'Leyendo la tarjeta…' : 'Cargando el lector (solo la primera vez)…';
      const w = await getWorker((m) => {
        if (m.status === 'recognizing text') { bar.style.width = (20 + m.progress * 78) + '%'; st.textContent = 'Leyendo la tarjeta… ' + Math.round(m.progress * 100) + '%'; }
        else if (!worker && typeof m.progress === 'number') { bar.style.width = (4 + m.progress * 14) + '%'; }
      });
      const { data } = await w.recognize(canvas, { rotateAuto: true }, { text: true, blocks: true });
      bar.style.width = '100%';
      const lines = linesFrom(data);
      const r = P.parseCard(lines);
      openReview(r, lines.map((l) => l.text).join('\n'));
      if (!r.nombre && !r.email && !r.movil) toast('No he podido leer bien la tarjeta. Revisa los campos o prueba otra foto con más luz.', 5000);
    } catch (e) {
      console.error(e);
      toast('Error al leer la foto: ' + (e && e.message ? e.message : e), 5000);
      show('home');
    }
  }

  // ---------- Revisión ----------
  function openReview(r, raw) {
    current = r; apellidoManual = false;
    $('nombre').value = r.nombre || '';
    $('empresa').value = r.empresa || '';
    $('cargo').value = r.cargo || '';
    $('movil').value = r.movil || '';
    $('email').value = r.email || '';
    $('empTag').textContent = r.empresaFuente === 'dominio' ? 'sacada del dominio del correo' : '';
    const ph = $('phones'); ph.textContent = '';
    for (const t of r.otrosTelefonos || []) {
      const b = document.createElement('button'); b.type = 'button'; b.textContent = 'Usar ' + t;
      b.addEventListener('click', () => { const old = $('movil').value; $('movil').value = t; b.textContent = 'Usar ' + old; if (!old) b.remove(); });
      ph.appendChild(b);
    }
    $('raw').textContent = raw || '';
    $('rawBox').classList.toggle('hidden', !raw);
    $('savedHelp').classList.add('hidden');
    recompute();
    show('review');
  }

  function recompute() {
    if (!apellidoManual) $('apellido').value = P.composeApellido($('empresa').value, $('cargo').value);
    $('apeTag').textContent = apellidoManual ? 'editado a mano · ↺ automático' : 'automático: ** EMPRESA ** cargo';
    const n = $('nombre').value.trim(), a = $('apellido').value.trim();
    $('pvName').textContent = (n + ' ' + a).trim() || 'Contacto sin nombre';
    $('pvSub').textContent = [$('movil').value.trim(), $('email').value.trim()].filter(Boolean).join(' · ');
    const ini = n.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase();
    $('av').textContent = ini || '?';
  }
  for (const id of ['nombre', 'empresa', 'cargo', 'movil', 'email']) $(id).addEventListener('input', recompute);
  $('apellido').addEventListener('input', () => { apellidoManual = true; recompute(); });
  $('apeTag').addEventListener('click', () => { if (apellidoManual) { apellidoManual = false; recompute(); } });
  $('email').addEventListener('change', () => {
    // Si no hay empresa, la saca del dominio del correo
    if (!$('empresa').value.trim()) {
      const c = P.companyFromEmail($('email').value.trim().toLowerCase());
      if (c) { $('empresa').value = c; $('empTag').textContent = 'sacada del dominio del correo'; recompute(); }
    }
  });

  function contactFromForm() {
    return {
      nombre: $('nombre').value.trim(), apellido: $('apellido').value.trim(),
      empresa: $('empresa').value.trim(), cargo: $('cargo').value.trim(),
      movil: $('movil').value.trim(), email: $('email').value.trim()
    };
  }

  function fileName(c) {
    const base = (c.nombre || c.empresa || 'contacto').normalize('NFD').replace(/[̀-ͯ]/g, '')
      .replace(/[^A-Za-z0-9 ]+/g, '').trim().replace(/\s+/g, '_');
    return (base || 'contacto') + '.vcf';
  }

  function deliver(vcf, name) {
    const blob = new Blob([vcf], { type: 'text/x-vcard;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  }

  $('save').addEventListener('click', () => {
    const c = contactFromForm();
    if (!c.nombre && !c.movil && !c.email) { toast('Rellena al menos el nombre, el móvil o el correo.'); return; }
    deliver(P.buildVCard(c), fileName(c));
    addHistory(c);
    $('savedHelp').classList.remove('hidden');
    toast('Contacto generado. Ábrelo para añadirlo a Contactos.', 4500);
  });
  $('back').addEventListener('click', () => { show('home'); renderHistory(); });
  $('manual').addEventListener('click', () => openReview({ nombre: '', empresa: '', cargo: '', movil: '', email: '', otrosTelefonos: [] }, ''));

  for (const id of ['cam', 'gal']) $(id).addEventListener('change', (e) => { const f = e.target.files[0]; e.target.value = ''; handleFile(f); });

  // ---------- Historial (solo en este móvil) ----------
  function readHist() { try { return JSON.parse(localStorage.getItem(HKEY)) || []; } catch (e) { return []; } }
  function writeHist(h) { try { localStorage.setItem(HKEY, JSON.stringify(h.slice(0, 100))); } catch (e) {} }
  function addHistory(c) {
    const h = readHist().filter((x) => !(x.nombre === c.nombre && x.movil === c.movil && x.email === c.email));
    h.unshift(Object.assign({ fecha: Date.now() }, c)); writeHist(h);
  }
  function renderHistory() {
    const ul = $('histList'), h = readHist(); ul.textContent = '';
    $('exportAll').classList.toggle('hidden', h.length < 2);
    if (!h.length) { const li = document.createElement('li'); li.className = 'empty'; li.textContent = 'Aún no has creado ningún contacto.'; ul.appendChild(li); return; }
    h.slice(0, 30).forEach((c, i) => {
      const li = document.createElement('li');
      const t = document.createElement('div'); t.className = 't';
      const d1 = document.createElement('div'); d1.textContent = (c.nombre + ' ' + c.apellido).trim() || c.email || c.movil;
      const d2 = document.createElement('small'); d2.textContent = [c.movil, c.email].filter(Boolean).join(' · ');
      t.append(d1, d2);
      const b1 = document.createElement('button'); b1.className = 'ghost'; b1.type = 'button'; b1.textContent = 'Editar';
      b1.addEventListener('click', () => { openReview(Object.assign({ otrosTelefonos: [] }, c), ''); if (c.apellido !== P.composeApellido(c.empresa, c.cargo)) { apellidoManual = true; $('apellido').value = c.apellido; recompute(); } });
      const b2 = document.createElement('button'); b2.className = 'ghost'; b2.type = 'button'; b2.textContent = '✕'; b2.setAttribute('aria-label', 'Quitar de la lista');
      b2.addEventListener('click', () => { const hh = readHist(); hh.splice(i, 1); writeHist(hh); renderHistory(); });
      li.append(t, b1, b2); ul.appendChild(li);
    });
  }
  $('exportAll').addEventListener('click', () => {
    const h = readHist(); if (!h.length) return;
    deliver(h.map(P.buildVCard).join(''), 'contactos_tarjetas.vcf');
    toast(h.length + ' contactos en un único archivo.');
  });
  renderHistory();

  // Precarga el lector en segundo plano
  setTimeout(() => { getWorker(null).catch(() => {}); }, 1200);

  // ---------- Instalable / sin conexión ----------
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
}
