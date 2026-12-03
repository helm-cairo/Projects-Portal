/* Helm Portal — shared downloads: real Excel (.xlsx) files and PDF tables.
 *
 *   HelmExport.excel('name.xlsx', [{name:'Sheet', rows:[[header...], [row...], ...]}])
 *   HelmExport.pdf('name.pdf', 'Title', 'sub line', rows, {landscape})
 *   HelmExport.choose(title, {excel: fn, pdf: fn})   // small box: Excel or PDF
 *
 * Excel: no library — the .xlsx is written here (a zip of a few XML files), right-to-left,
 * bold green header row, frozen header, column widths that fit the text. Numbers stay numbers.
 * PDF: the table is drawn with html2pdf (loaded from cdnjs only when needed).
 * Nothing is sent anywhere: files are made in the browser and downloaded.
 */
(function () {
  'use strict';

  // ---------- zip (stored, no compression) ----------
  var CRC = (function () { var t = []; for (var n = 0; n < 256; n++) { var c = n; for (var k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
  function crc32(b) { var c = 0xFFFFFFFF; for (var i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }
  function zip(files, type) {
    var enc = new TextEncoder(), parts = [], cd = [], off = 0;
    files.forEach(function (f) {
      var nm = enc.encode(f.name), data = enc.encode(f.text), crc = crc32(data), sz = data.length;
      var lh = new DataView(new ArrayBuffer(30));
      lh.setUint32(0, 0x04034b50, true); lh.setUint16(4, 20, true); lh.setUint16(6, 0x0800, true); lh.setUint16(12, 33, true);
      lh.setUint32(14, crc, true); lh.setUint32(18, sz, true); lh.setUint32(22, sz, true); lh.setUint16(26, nm.length, true);
      parts.push(new Uint8Array(lh.buffer), nm, data);
      var ch = new DataView(new ArrayBuffer(46));
      ch.setUint32(0, 0x02014b50, true); ch.setUint16(4, 20, true); ch.setUint16(6, 20, true); ch.setUint16(8, 0x0800, true); ch.setUint16(14, 33, true);
      ch.setUint32(16, crc, true); ch.setUint32(20, sz, true); ch.setUint32(24, sz, true); ch.setUint16(28, nm.length, true); ch.setUint32(42, off, true);
      cd.push(new Uint8Array(ch.buffer), nm);
      off += 30 + nm.length + sz;
    });
    var cdsz = cd.reduce(function (a, b) { return a + b.length; }, 0), eo = new DataView(new ArrayBuffer(22));
    eo.setUint32(0, 0x06054b50, true); eo.setUint16(8, files.length, true); eo.setUint16(10, files.length, true); eo.setUint32(12, cdsz, true); eo.setUint32(16, off, true);
    return new Blob(parts.concat(cd, [new Uint8Array(eo.buffer)]), { type: type });
  }

  // ---------- xlsx ----------
  var XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
  function x(s) { return String(s).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  function col(i) { var s = ''; i++; while (i > 0) { var m = (i - 1) % 26; s = String.fromCharCode(65 + m) + s; i = Math.floor((i - 1) / 26); } return s; }
  function isNum(v) { return typeof v === 'number' && isFinite(v); }
  function sheetXml(rows) {
    var n = rows.reduce(function (a, r) { return Math.max(a, r.length); }, 0), w = [];
    for (var i = 0; i < n; i++) {
      var mx = 6;
      rows.forEach(function (r) { var v = r[i]; if (v != null) mx = Math.max(mx, String(v).length + 2); });
      w.push(Math.min(mx, 50));
    }
    var cols = w.length ? '<cols>' + w.map(function (v, i) { return '<col min="' + (i + 1) + '" max="' + (i + 1) + '" width="' + v + '" customWidth="1"/>'; }).join('') + '</cols>' : '';
    var data = rows.map(function (r, ri) {
      return '<row r="' + (ri + 1) + '">' + r.map(function (v, ci) {
        if (v == null || v === '') return '';
        var ref = col(ci) + (ri + 1), st = ri === 0 ? ' s="1"' : ' s="2"';
        if (ri > 0 && isNum(v)) return '<c r="' + ref + '"' + st + '><v>' + v + '</v></c>';
        return '<c r="' + ref + '"' + st + ' t="inlineStr"><is><t xml:space="preserve">' + x(v) + '</t></is></c>';
      }).join('') + '</row>';
    }).join('');
    return XML + '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView rightToLeft="1" workbookViewId="0">' +
      (rows.length > 1 ? '<pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/>' : '') + '</sheetView></sheetViews>' + cols + '<sheetData>' + data + '</sheetData></worksheet>';
  }
  function xlsx(sheets) {
    var used = {};
    sheets = sheets.map(function (s, i) {
      var nm = String(s.name || ('Sheet' + (i + 1))).replace(/[\\\/\?\*\[\]:]/g, ' ').slice(0, 31).trim() || ('Sheet' + (i + 1));
      while (used[nm]) nm = nm.slice(0, 28) + ' ' + (i + 1); used[nm] = 1;
      return { name: nm, rows: s.rows || [] };
    });
    var styles = XML + '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
      '<fonts count="2"><font><sz val="11"/><name val="Arial"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Arial"/></font></fonts>' +
      '<fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF006838"/><bgColor indexed="64"/></patternFill></fill></fills>' +
      '<borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border><border><left style="thin"><color rgb="FFD3E6DB"/></left><right style="thin"><color rgb="FFD3E6DB"/></right><top style="thin"><color rgb="FFD3E6DB"/></top><bottom style="thin"><color rgb="FFD3E6DB"/></bottom><diagonal/></border></borders>' +
      '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
      '<cellXfs count="3"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>' +
      '<xf numFmtId="0" fontId="1" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1" readingOrder="2"/></xf>' +
      '<xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1"><alignment vertical="top" readingOrder="2"/></xf></cellXfs>' +
      '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>';
    var files = [
      { name: '[Content_Types].xml', text: XML + '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' +
        sheets.map(function (s, i) { return '<Override PartName="/xl/worksheets/sheet' + (i + 1) + '.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>'; }).join('') + '</Types>' },
      { name: '_rels/.rels', text: XML + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>' },
      { name: 'xl/workbook.xml', text: XML + '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><bookViews><workbookView/></bookViews><sheets>' +
        sheets.map(function (s, i) { return '<sheet name="' + x(s.name) + '" sheetId="' + (i + 1) + '" r:id="rId' + (i + 1) + '"/>'; }).join('') + '</sheets></workbook>' },
      { name: 'xl/_rels/workbook.xml.rels', text: XML + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
        sheets.map(function (s, i) { return '<Relationship Id="rId' + (i + 1) + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet' + (i + 1) + '.xml"/>'; }).join('') +
        '<Relationship Id="rId' + (sheets.length + 1) + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>' },
      { name: 'xl/styles.xml', text: styles }
    ];
    sheets.forEach(function (s, i) { files.push({ name: 'xl/worksheets/sheet' + (i + 1) + '.xml', text: sheetXml(s.rows) }); });
    return zip(files, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  }

  // ---------- download ----------
  function download(filename, blob) {
    var url = URL.createObjectURL(blob), a = document.createElement('a');
    a.href = url; a.download = filename; a.rel = 'noopener'; a.style.display = 'none';
    document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(url); a.remove(); }, 4000);
  }
  function excel(filename, sheets) { download(filename, xlsx(sheets)); }

  // ---------- pdf (table) ----------
  var lib = null;
  function loadPdf() {
    if (window.html2pdf) return Promise.resolve(window.html2pdf);
    if (lib) return lib;
    lib = new Promise(function (res, rej) {
      var sc = document.createElement('script');
      sc.src = 'https://cdnjs.cloudflare.com/ajax/libs/html2pdf.js/0.10.1/html2pdf.bundle.min.js';
      sc.onload = function () { res(window.html2pdf); };
      sc.onerror = function () { lib = null; rej(new Error('load')); };
      document.head.appendChild(sc);
    });
    return lib;
  }
  function h(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function tableHtml(rows) {
    var head = rows[0] || [], body = rows.slice(1);
    return '<table><thead><tr>' + head.map(function (v) { return '<th>' + h(v) + '</th>'; }).join('') + '</tr></thead><tbody>' +
      body.map(function (r) { return '<tr>' + head.map(function (_, i) { var v = r[i]; return '<td' + (typeof v === 'number' ? ' class="n"' : '') + '>' + h(v == null ? '' : (typeof v === 'number' ? v.toLocaleString('en-US') : v)) + '</td>'; }).join('') + '</tr>'; }).join('') + '</tbody></table>';
  }
  async function pdf(filename, title, sub, rows, opts) {
    opts = opts || {};
    var cols = (rows[0] || []).length, land = opts.landscape != null ? opts.landscape : cols > 6;
    var L = await loadPdf();
    var wrap = document.createElement('div');
    wrap.style.cssText = 'position:fixed;left:-10000px;top:0;z-index:-1';
    var host = document.createElement('div');
    host.style.cssText = 'width:' + (land ? 1080 : 760) + 'px;background:#fff;color:#13261c;font-family:Cairo,Tahoma,Arial,sans-serif;direction:rtl;padding:6px';
    var logo = opts.logo || '';
    host.innerHTML = '<style>.hx h1{font-size:20px;margin:0 0 2px}.hx .s{color:#4a5d52;font-size:12px}.hx{display:flex;justify-content:space-between;align-items:center;border-bottom:3px solid #006838;padding-bottom:8px;margin-bottom:10px}.hx img{height:44px}' +
      'table{width:100%;border-collapse:collapse;font-size:' + (cols > 12 ? 9 : cols > 8 ? 10.5 : 12) + 'px}th{background:#006838;color:#fff;font-weight:700;padding:6px 4px;border:1px solid #006838}td{padding:5px 4px;border:1px solid #d3e6db;vertical-align:top}tr:nth-child(even) td{background:#f3faf6}td.n{text-align:center}tr{page-break-inside:avoid}</style>' +
      '<div class="hx"><div><h1>' + h(title) + '</h1><div class="s">' + h(sub || '') + '</div></div>' + (logo ? '<img src="' + h(logo) + '" alt="">' : '') + '</div>' + tableHtml(rows);
    wrap.appendChild(host); document.body.appendChild(wrap);
    // html2canvas drops spaces between Arabic words; non-breaking spaces keep each phrase together
    var tw = document.createTreeWalker(host, NodeFilter.SHOW_TEXT), tn;
    while ((tn = tw.nextNode())) { if (tn.parentNode && tn.parentNode.nodeName !== 'STYLE') tn.nodeValue = tn.nodeValue.replace(/ +/g, ' '); }
    try {
      if (document.fonts && document.fonts.ready) await document.fonts.ready;
      var blob = await L().set({ margin: [8, 8, 10, 8], image: { type: 'jpeg', quality: 0.95 }, html2canvas: { scale: 2, backgroundColor: '#ffffff', useCORS: true },
        jsPDF: { unit: 'mm', format: 'a4', orientation: land ? 'landscape' : 'portrait' }, pagebreak: { mode: ['css', 'legacy'], avoid: ['tr'] } }).from(host).outputPdf('blob');
      download(filename, blob);
    } finally { wrap.remove(); }
  }

  // ---------- "Excel or PDF?" box ----------
  var IC_X = '<svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 3h9l4 4v14H6z"/><path d="M14 3v5h5"/><path d="M9 12l4 5M13 12l-4 5"/></svg>';
  var IC_P = '<svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 3h9l4 4v14H6z"/><path d="M14 3v5h5"/><path d="M9 13h6M9 17h4"/></svg>';
  function choose(title, fns) {
    var el = document.createElement('div');
    el.setAttribute('style', 'position:fixed;inset:0;z-index:200;background:rgba(10,20,14,.5);display:grid;place-items:center;padding:16px;font-family:inherit');
    var btn = function (k, ic, t, s, c) { return '<button type="button" data-k="' + k + '" style="display:flex;align-items:center;gap:12px;width:100%;text-align:right;border:1.5px solid #d3e6db;background:#fff;border-radius:14px;padding:14px;font:inherit;cursor:pointer;color:#13261c;margin-bottom:10px"><span style="color:' + c + ';flex:none;display:grid">' + ic + '</span><span style="display:flex;flex-direction:column"><b style="font-size:16px">' + t + '</b><small style="color:#4a5d52;font-size:12.5px">' + s + '</small></span></button>'; };
    el.innerHTML = '<div role="dialog" aria-modal="true" style="background:#fff;border-radius:20px;padding:20px;width:min(400px,100%);box-shadow:0 12px 40px rgba(0,0,0,.2);direction:rtl">' +
      '<h3 style="margin:0 0 4px;font-size:18px">تحميل ' + h(title || '') + '</h3><p style="margin:0 0 14px;color:#4a5d52;font-size:13px">اختاري نوع الملف:</p>' +
      (fns.excel ? btn('excel', IC_X, 'Excel', 'ملف تقدري تعدّلي فيه وترتّبي وتحسبي', '#1d6f42') : '') +
      (fns.pdf ? btn('pdf', IC_P, 'PDF', 'للطباعة أو الإرسال على واتساب', '#b42318') : '') +
      '<p data-msg style="margin:0 0 8px;color:#4a5d52;font-size:13px;min-height:1em"></p>' +
      '<button type="button" data-x style="border:0;background:#e6f4ec;color:#006838;border-radius:12px;padding:8px 18px;font:inherit;font-weight:600;cursor:pointer">إلغاء</button></div>';
    document.body.appendChild(el);
    var close = function () { el.remove(); document.removeEventListener('keydown', onKey); };
    var onKey = function (e) { if (e.key === 'Escape') close(); };
    document.addEventListener('keydown', onKey);
    el.addEventListener('click', async function (e) {
      if (e.target === el || e.target.closest('[data-x]')) { close(); return; }
      var b = e.target.closest('[data-k]'); if (!b) return;
      var msg = el.querySelector('[data-msg]');
      el.querySelectorAll('[data-k]').forEach(function (z) { z.disabled = true; z.style.opacity = '.6'; });
      msg.textContent = 'بنجهّز الملف…';
      try { await fns[b.getAttribute('data-k')](); close(); }
      catch (err) { console.warn('export', err); msg.textContent = b.getAttribute('data-k') === 'pdf' ? 'تعذّر تجهيز ملف PDF — اتأكدي من الإنترنت وجرّبي تاني.' : 'تعذّر تجهيز الملف — جرّبي تاني.'; el.querySelectorAll('[data-k]').forEach(function (z) { z.disabled = false; z.style.opacity = '1'; }); }
    });
  }

  window.HelmExport = { xlsx: xlsx, excel: excel, pdf: pdf, choose: choose, download: download };
})();
