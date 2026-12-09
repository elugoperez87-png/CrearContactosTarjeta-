/* Extrae nombre, empresa, cargo, móvil y email del texto de una tarjeta de visita. */
(function (root) {
  'use strict';

  var GENERIC_DOMAINS = ['gmail', 'googlemail', 'hotmail', 'outlook', 'live', 'msn', 'yahoo', 'ymail',
    'icloud', 'me', 'mac', 'aol', 'gmx', 'protonmail', 'proton', 'yandex', 'mail', 'zoho', 'terra',
    'telefonica', 'movistar', 'orange', 'vodafone', 'ono', 'jazztel', 'wanadoo', 'libero', 'qq', '163'];
  var SECOND_LEVEL = ['com', 'co', 'org', 'net', 'gob', 'gov', 'edu', 'ac', 'nom', 'ltd', 'plc'];

  var JOB_WORDS = ['director', 'directora', 'dirección', 'direccion', 'gerente', 'responsable', 'resp.',
    'jefe', 'jefa', 'manager', 'ceo', 'cto', 'cfo', 'coo', 'cmo', 'cio', 'comercial', 'ventas', 'sales',
    'ingeniero', 'ingeniera', 'técnico', 'tecnico', 'técnica', 'tecnica', 'consultor', 'consultora',
    'asesor', 'asesora', 'administrador', 'administradora', 'administración', 'presidente', 'presidenta',
    'socio', 'socia', 'fundador', 'fundadora', 'founder', 'co-founder', 'cofundador', 'coordinador',
    'coordinadora', 'delegado', 'delegada', 'account', 'ejecutivo', 'ejecutiva', 'executive', 'analista',
    'analyst', 'arquitecto', 'arquitecta', 'abogado', 'abogada', 'departamento', 'dpto', 'dept', 'head',
    'lead', 'specialist', 'especialista', 'representative', 'representante', 'agente', 'secretario',
    'secretaria', 'asistente', 'assistant', 'officer', 'partner', 'owner', 'propietario', 'propietaria',
    'marketing', 'compras', 'logística', 'logistica', 'export', 'area', 'área', 'key', 'product',
    'desarrollo', 'developer', 'engineer', 'project', 'proyectos', 'operaciones', 'operations',
    'recursos', 'rrhh', 'calidad', 'atención', 'atencion', 'kam', 'gestor', 'gestora', 'supervisor',
    'supervisora', 'encargado', 'encargada', 'doctor', 'doctora', 'dr.', 'dra.', 'médico', 'medico',
    'vicepresidente', 'vp', 'adjunto', 'adjunta', 'consejero', 'consejera', 'diseñador', 'diseñadora',
    'designer', 'business', 'development', 'customer', 'service', 'mánager', 'nacional', 'regional',
    'zona', 'country', 'general', 'senior', 'junior', 'interim'];

  var COMPANY_MARKERS = /\b(s\.?\s?l\.?\s?u\.?|s\.?\s?l\.?|s\.?\s?a\.?\s?u\.?|s\.?\s?a\.?|s\.?\s?coop\.?|sociedad|gmbh|ltd\.?|limited|inc\.?|llc|corp\.?|corporation|group|grupo|holding|s\.?\s?r\.?\s?l\.?|s\.?\s?p\.?\s?a\.?|b\.?v\.?|ag|plc|cía|cia|hnos\.?|hermanos|asociados|ingeniería|ingenieria|consulting|abogados|solutions|soluciones|technologies|tecnologías|tecnologias|industrias|industrial|systems|sistemas|servicios|services|logistics|logística)\b/i;
  var ADDRESS_WORDS = /\b(c\/|calle|avda|avenida|av\.|plaza|pza|paseo|pº|camino|carretera|ctra|pol\.?|polígono|poligono|parque|nave|nº|n°|planta|piso|puerta|edificio|edif|local|cp|c\.p\.|apdo|street|st\.|road|rd\.|suite|floor|madrid|barcelona|valencia|sevilla|bilbao|zaragoza|málaga|malaga|españa|spain|ronda|travesía|urb\.?|urbanización|bajo|km)\b/i;
  var WEB_RE = /\b((?:https?:\/\/)?(?:www\.)[a-z0-9-]+(?:\.[a-z0-9-]+)+|https?:\/\/[a-z0-9-]+(?:\.[a-z0-9-]+)+)/i;

  function clean(s) { return String(s || '').replace(/[|_]+/g, ' ').replace(/\s+/g, ' ').trim(); }
  function stripAccents(s) { return s.normalize('NFD').replace(/[\u0300-\u036f]/g, ''); }

  function titleCase(s) {
    var lowers = ['de', 'del', 'la', 'las', 'los', 'y', 'e', 'da', 'do', 'dos', 'van', 'von', 'di'];
    return s.toLowerCase().split(' ').map(function (w, i) {
      if (i > 0 && lowers.indexOf(w) >= 0) return w;
      return w.split('-').map(function (p) { return p.charAt(0).toUpperCase() + p.slice(1); }).join('-');
    }).join(' ');
  }
  function isAllCaps(s) { var l = s.replace(/[^A-Za-zÁÉÍÓÚÜÑáéíóúüñ]/g, ''); return l.length > 1 && l === l.toUpperCase(); }

  // ---------- Email ----------
  function findEmail(text) {
    var t = text
      .replace(/\s*(\(at\)|\[at\]| at )\s*/gi, '@')
      .replace(/\s*@\s*/g, '@')
      .replace(/(@[a-z0-9-]+)\s*[.,]\s*(?=[a-z]{2,})/gi, '$1.');
    var re = /[a-z0-9][a-z0-9._%+-]*@[a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z]{2,}/gi;
    var m = t.match(re);
    if (!m) return '';
    var e = m[0].toLowerCase().replace(/^e?-?mail:?/, '').replace(/\.+$/, '');
    return e;
  }

  // ---------- Dominio -> empresa ----------
  function domainLabel(host) {
    host = String(host || '').toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '').split('/')[0];
    var parts = host.split('.').filter(Boolean);
    if (parts.length < 2) return '';
    parts.pop(); // TLD
    if (parts.length > 1 && SECOND_LEVEL.indexOf(parts[parts.length - 1]) >= 0) parts.pop();
    return parts[parts.length - 1] || '';
  }
  function companyFromDomain(host) {
    var label = domainLabel(host);
    if (!label || GENERIC_DOMAINS.indexOf(label) >= 0) return '';
    return label.replace(/[-_]+/g, ' ').toUpperCase();
  }
  function companyFromEmail(email) {
    if (!email || email.indexOf('@') < 0) return '';
    return companyFromDomain(email.split('@')[1]);
  }

  // ---------- Teléfonos ----------
  function normalizePhone(raw) {
    var plus = /^\s*(\+|00)/.test(raw);
    var d = raw.replace(/[^\d]/g, '');
    if (/^00/.test(d)) d = d.slice(2);
    if (d.length === 9 && /^[6789]/.test(d)) return { e164: '+34' + d, cc: '34', nat: d };
    if (d.length === 11 && /^34[6789]/.test(d)) return { e164: '+' + d, cc: '34', nat: d.slice(2) };
    if (plus || d.length > 10) return { e164: '+' + d, cc: '', nat: d };
    return { e164: d, cc: '', nat: d };
  }
  function formatPhone(p) {
    if (p.cc === '34') return '+34 ' + p.nat.replace(/(\d{3})(\d{3})(\d{3})/, '$1 $2 $3');
    return p.e164;
  }
  function findPhones(lines) {
    var out = [];
    var segs = [];
    lines.forEach(function (line, idx) {
      line.split(/\s+[\/|]\s+|\s{3,}|\s+[-–]\s+(?=\+?\d)/).forEach(function (s) { segs.push([s, idx]); });
    });
    segs.forEach(function (pair) {
      var line = pair[0], idx = pair[1];
      if (/@/.test(line)) return;
      // corrige O/o/l leídos dentro de números
      var fixed = line.replace(/(\d)[Oo](?=\d)/g, '$10').replace(/(\d)[lI|](?=\d)/g, '$11');
      var re = /(\+|00)?\s*\(?\d[\d\s().\-\/]{7,}\d/g, m;
      while ((m = re.exec(fixed))) {
        var raw = m[0];
        var digits = raw.replace(/\D/g, '');
        if (digits.length < 9 || digits.length > 15) continue;
        if (/^(0?8|0?1)\d{3}$/.test(digits)) continue;
        var before = fixed.slice(Math.max(0, m.index - 14), m.index).toLowerCase();
        var p = normalizePhone(raw);
        var score = 0;
        if (/(m[oó]vil|movil|mob|mvl|cel|cell|gsm|whats|\bm\b\.?|\bm\s*[:.])/.test(before)) score += 5;
        if (/(fax)/.test(before)) score -= 10;
        if (/(tel|tlf|tfno|phone|fijo|\bt\b\.?|\bt\s*[:.])/.test(before)) score -= 1;
        if (p.cc === '34' && /^[67]/.test(p.nat)) score += 4;
        if (p.cc === '34' && /^[89]/.test(p.nat)) score -= 2;
        out.push({ text: formatPhone(p), score: score, line: idx });
      }
    });
    var seen = {};
    return out.filter(function (p) { if (seen[p.text]) return false; seen[p.text] = 1; return true; })
      .sort(function (a, b) { return b.score - a.score; });
  }

  // ---------- Cargo ----------
  function jobScore(line) {
    var l = ' ' + line.toLowerCase().replace(/[,;]/g, ' ') + ' ';
    var hits = 0;
    JOB_WORDS.forEach(function (w) {
      var re = new RegExp('[\\s/(]' + w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?=[\\s/).:]|$)', 'i');
      if (re.test(l)) hits++;
    });
    return hits;
  }

  // ---------- Nombre ----------
  var NAME_WORD = /^[A-ZÁÉÍÓÚÜÑ][a-záéíóúüñ'’]+(?:-[A-ZÁÉÍÓÚÜÑ][a-záéíóúüñ'’]+)?$|^[A-ZÁÉÍÓÚÜÑ'’-]{2,}$|^(de|del|la|las|los|y|da|van|von|di|DE|DEL|LA|Y)$|^[A-ZÁÉÍÓÚÜÑ]\.$/;
  function nameScore(line, ctx) {
    var words = line.split(' ');
    if (words.length < 2 || words.length > 5) return -99;
    if (/[\d@:\/\\#&%]/.test(line)) return -99;
    if (ADDRESS_WORDS.test(line) || COMPANY_MARKERS.test(line) || WEB_RE.test(line)) return -99;
    if (jobScore(line) > 0) return -99;
    var ok = words.filter(function (w) { return NAME_WORD.test(w); }).length;
    if (ok < words.length) return -99;
    var s = 2;
    if (words.length === 2 || words.length === 3) s += 2;
    if (ctx.local) {
      var plain = stripAccents(line.toLowerCase());
      var parts = ctx.local.split(/[._-]+/).filter(function (p) { return p.length > 1; });
      parts.forEach(function (p) { if (plain.indexOf(p) >= 0) s += 4; });
      // jperez -> j + perez
      var first = stripAccents(words[0].toLowerCase());
      words.slice(1).forEach(function (w) {
        var lw = stripAccents(w.toLowerCase());
        if (lw.length > 2 && ctx.local.indexOf(lw) >= 0) s += 3;
        if (ctx.local === first.charAt(0) + lw) s += 3;
      });
      if (ctx.local.indexOf(first) === 0 && first.length > 2) s += 3;
    }
    if (ctx.companyWords) {
      var lc = stripAccents(line.toLowerCase());
      ctx.companyWords.forEach(function (cw) { if (cw.length > 2 && lc.indexOf(cw) >= 0) s -= 6; });
    }
    if (ctx.height) s += ctx.height; // letra grande
    if (ctx.nearJob) s += 3;
    return s;
  }

  function nameFromLocal(local) {
    var parts = local.split(/[._-]+/).filter(function (p) { return /^[a-z]{2,}$/.test(p); });
    if (parts.length >= 2 && ['info', 'contacto', 'ventas', 'sales', 'admin', 'hola', 'hello', 'office', 'oficina', 'comercial'].indexOf(parts[0]) < 0)
      return titleCase(parts.join(' '));
    return '';
  }

  /**
   * lines: [{text, height}] o string[]; devuelve campos.
   */
  function parseCard(input) {
    var lines = (Array.isArray(input) ? input : String(input).split(/\n/)).map(function (l) {
      return typeof l === 'string' ? { text: clean(l), height: 0 } : { text: clean(l.text), height: l.height || 0 };
    }).filter(function (l) { return l.text.length > 1; });
    var texts = lines.map(function (l) { return l.text; });
    var all = texts.join('\n');

    var email = findEmail(all);
    var local = email ? stripAccents(email.split('@')[0]) : '';
    var webM = all.match(WEB_RE);
    var web = webM ? webM[0] : '';

    var phones = findPhones(texts);
    var movil = phones.length ? phones[0].text : '';

    // Empresa: línea con forma jurídica u otra marca
    var empresa = '', empresaLine = -1;
    texts.forEach(function (t, i) {
      if (empresa) return;
      if (/@/.test(t) || WEB_RE.test(t) || ADDRESS_WORDS.test(t) || /\d{4,}/.test(t)) return;
      if (COMPANY_MARKERS.test(t) && jobScore(t) === 0) { empresa = t; empresaLine = i; }
    });
    var domainCompany = companyFromEmail(email) || (web ? companyFromDomain(web) : '');
    if (!empresa && domainCompany) {
      // ¿alguna línea coincide con el dominio? (ej. logotipo "ACME Robotics")
      var dc = stripAccents(domainCompany.toLowerCase()).replace(/\s+/g, '');
      texts.forEach(function (t, i) {
        if (empresa || /@/.test(t) || WEB_RE.test(t)) return;
        var tt = stripAccents(t.toLowerCase()).replace(/[^a-z0-9]/g, '');
        if (tt.length >= 3 && tt.length <= dc.length + 25 && (tt.indexOf(dc) >= 0 || (dc.indexOf(tt) >= 0 && tt.length >= 4))) {
          empresa = t; empresaLine = i;
        }
      });
    }
    var empresaFuente = empresa ? 'tarjeta' : '';
    if (!empresa && domainCompany) { empresa = domainCompany; empresaFuente = 'dominio'; }
    empresa = empresa.replace(/^[^\wÀ-ÿ]+|[^\wÀ-ÿ.]+$/g, '').trim();

    // Cargo
    var cargo = '', cargoLine = -1, best = 0;
    texts.forEach(function (t, i) {
      if (i === empresaLine || /@/.test(t) || /\d{5,}/.test(t) || WEB_RE.test(t) || ADDRESS_WORDS.test(t)) return;
      var js = jobScore(t);
      if (js > best) { best = js; cargo = t; cargoLine = i; }
    });
    if (cargo && cargoLine + 1 < texts.length && cargoLine + 1 !== empresaLine) {
      // cargo en dos líneas: "Responsable de" / "Ventas Zona Norte"
      var nxt = texts[cargoLine + 1];
      if (/\b(de|del|y|&)$/i.test(cargo) && nxt.length < 40 && !/[@\d]/.test(nxt)) cargo += ' ' + nxt;
    }

    // Nombre
    var maxH = Math.max.apply(null, lines.map(function (l) { return l.height; }).concat([1]));
    var companyWords = empresa ? stripAccents(empresa.toLowerCase()).split(/\s+/) : null;
    var nombre = '', bestN = -1;
    lines.forEach(function (l, i) {
      if (i === empresaLine || i === cargoLine) return;
      var sc = nameScore(l.text, {
        local: local, companyWords: companyWords,
        height: l.height ? Math.round(3 * l.height / maxH) : 0,
        nearJob: cargoLine >= 0 && Math.abs(i - cargoLine) === 1
      });
      if (sc > bestN) { bestN = sc; nombre = l.text; }
    });
    var nombreFuente = nombre ? 'tarjeta' : '';
    if (!nombre && local) { nombre = nameFromLocal(local); if (nombre) nombreFuente = 'correo'; }
    if (nombre && isAllCaps(nombre)) nombre = titleCase(nombre);
    if (cargo && isAllCaps(cargo) && cargo.length > 5) cargo = cargo.charAt(0) + cargo.slice(1).toLowerCase();

    return {
      nombre: nombre, empresa: empresa, cargo: cargo, movil: movil, email: email,
      otrosTelefonos: phones.slice(1).map(function (p) { return p.text; }),
      web: web, empresaFuente: empresaFuente, nombreFuente: nombreFuente
    };
  }

  var LEGAL_TAIL = /[\s,]+(s\.?\s?l\.?\s?u\.?|s\.?\s?l\.?|s\.?\s?a\.?\s?u\.?|s\.?\s?a\.?|s\.?\s?coop\.?|gmbh|ltd\.?|inc\.?|llc|corp\.?|s\.?\s?r\.?\s?l\.?|b\.?v\.?)\s*$/i;
  function composeApellido(empresa, cargo) {
    var e = clean(clean(empresa).replace(LEGAL_TAIL, '')).toUpperCase();
    var c = clean(cargo);
    return clean((e ? '** ' + e + ' **' : '') + (c ? ' ' + c : ''));
  }

  function vEsc(s) { return String(s || '').replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/([,;])/g, '\\$1'); }
  function buildVCard(c) {
    var L = ['BEGIN:VCARD', 'VERSION:3.0',
      'N:' + vEsc(c.apellido) + ';' + vEsc(c.nombre) + ';;;',
      'FN:' + vEsc(clean(c.nombre + ' ' + c.apellido))];
    if (c.empresa) L.push('ORG:' + vEsc(c.empresa));
    if (c.cargo) L.push('TITLE:' + vEsc(c.cargo));
    if (c.movil) L.push('TEL;TYPE=CELL:' + c.movil.replace(/[^\d+]/g, ''));
    if (c.email) L.push('EMAIL;TYPE=WORK:' + c.email);
    L.push('END:VCARD');
    return L.join('\r\n') + '\r\n';
  }

  var api = { parseCard: parseCard, composeApellido: composeApellido, buildVCard: buildVCard,
    companyFromEmail: companyFromEmail, companyFromDomain: companyFromDomain };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.CardParser = api;
})(this);
