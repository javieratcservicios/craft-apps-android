/* Adaptador común para las apps Craft en la tablet. El wasm y el glue oficiales no se tocan. */
(() => {
  'use strict';
  const css = `
#craft-fab{position:fixed;right:10px;bottom:10px;z-index:2147483000;width:52px;height:52px;border-radius:26px;border:1px solid #55dcc1;background:#14232dcc;color:#eefaff;font:700 22px system-ui;touch-action:manipulation}
#craft-panel{position:fixed;right:10px;bottom:70px;z-index:2147483000;display:grid;grid-template-columns:1fr 1fr;gap:6px;padding:8px;background:#14232dee;border:1px solid #43616d;border-radius:12px}
#craft-panel[hidden]{display:none}
#craft-panel button,.craft-dlg button{min-width:96px;min-height:48px;border:1px solid #43616d;border-radius:8px;background:#233b48;color:#eefaff;font:600 14px system-ui}
#craft-panel button:active{background:#266f67}
.craft-dlg{max-width:min(90vw,480px);border:1px solid #55dcc1;border-radius:12px;padding:24px;background:#14232d;color:#fff;font:15px system-ui;z-index:2147483001}
.craft-dlg::backdrop{background:#000a}
.craft-dlg p{white-space:pre-wrap;margin:0 0 16px}`;
  let msgDlg, exitDlg, panel, backTime = 0, downloading = false;
  const canvas = () => document.querySelector('canvas');
  function dialog(html) {
    const d = document.createElement('dialog');
    d.className = 'craft-dlg'; d.innerHTML = html; document.body.appendChild(d);
    d.querySelectorAll('[data-close]').forEach(b => b.onclick = () => d.close());
    return d;
  }
  function message(text) {
    if (!msgDlg) return console.log(text);
    msgDlg.querySelector('p').textContent = text;
    if (!msgDlg.open) msgDlg.showModal();
  }
  function key(k, mods = {}) {
    const c = canvas(); if (c) c.focus();
    const code = /^[a-z]$/i.test(k) ? 'Key' + k.toUpperCase() : /^[0-9]$/.test(k) ? 'Digit' + k : k;
    const target = document.activeElement || document;
    for (const type of ['keydown', 'keyup'])
      target.dispatchEvent(new KeyboardEvent(type, {key: k, code, bubbles: true, cancelable: true, ...mods}));
  }
  async function download(url, name, given) {
    if (downloading) return message('Ya hay un guardado en curso.');
    downloading = true; let begun = false;
    try {
      let blob = given;
      if (!blob) {
        if (!/^(blob:|data:|https:\/\/[a-z-]+\.local\/)/.test(url)) throw new Error('Origen de descarga no permitido');
        blob = await (await fetch(url)).blob();
      }
      if (blob.size > 256 * 1024 * 1024) throw new Error('Archivo mayor de 256 MiB');
      if (!window.AndroidCraft) throw new Error('El guardado requiere la app Android');
      if (!AndroidCraft.beginDownload(name || 'archivo')) return;
      begun = true;
      for (let off = 0; off < blob.size; off += 49152) {
        const bytes = new Uint8Array(await blob.slice(off, off + 49152).arrayBuffer());
        let bin = ''; for (const b of bytes) bin += String.fromCharCode(b);
        if (!AndroidCraft.appendDownload(btoa(bin))) throw new Error('No se pudo transferir el archivo');
      }
      AndroidCraft.endDownload(); begun = false;
    } catch (e) { if (begun) AndroidCraft.cancelDownload(); message(String(e)); }
    finally { downloading = false; }
  }
  // File System Access API. Guardar = selector «crear documento» de Android.
  // Siempre la nuestra: la nativa del WebView pasa por onShowFileChooser y termina en el selector de «abrir».
  window.showSaveFilePicker = async (opts = {}) => {
    const name = opts.suggestedName || 'archivo';
    let parts = [];
    return {kind: 'file', name,
      queryPermission: async () => 'granted', requestPermission: async () => 'granted',
      getFile: async () => new File(parts, name),
      createWritable: async () => ({
        write: async d => {
          if (d && typeof d === 'object' && 'type' in d && !(d instanceof Blob)) {
            if (d.type === 'truncate') { if (!d.size) parts = []; return; }
            if (d.type !== 'write') return;
            d = d.data;
          }
          parts.push(d instanceof Blob ? d : new Blob([d]));
        },
        seek: async () => {}, truncate: async n => { if (!n) parts = []; },
        abort: async () => { parts = []; },
        close: async () => { await download(null, name, new Blob(parts)); }
      })};
  };
  // Abrir con el selector de Android vía <input type=file>.
  if (!window.showOpenFilePicker) window.showOpenFilePicker = (opts = {}) => new Promise((resolve, reject) => {
    const input = document.createElement('input');
    input.type = 'file'; input.multiple = !!opts.multiple; input.style.display = 'none';
    const acc = [];
    for (const ty of opts.types || []) for (const [mime, exts] of Object.entries(ty.accept || {})) acc.push(mime, ...[].concat(exts));
    if (acc.length) input.accept = acc.join(',');
    input.onchange = () => {
      const files = [...input.files]; input.remove();
      if (!files.length) return reject(new DOMException('Cancelado', 'AbortError'));
      resolve(files.map(f => ({kind: 'file', name: f.name, getFile: async () => f,
        queryPermission: async () => 'granted', requestPermission: async () => 'granted'})));
    };
    input.oncancel = () => { input.remove(); reject(new DOMException('Cancelado', 'AbortError')); };
    document.body.appendChild(input); input.click();
  });
  const anchorClick = HTMLAnchorElement.prototype.click;
  HTMLAnchorElement.prototype.click = function () {
    if (this.hasAttribute('download')) { void download(this.href, this.download); return; }
    return anchorClick.call(this);
  };
  document.addEventListener('click', e => {
    const a = e.target.closest && e.target.closest('a[download]');
    if (a) { e.preventDefault(); void download(a.href, a.download); }
  }, true);
  // Sin ventanas del navegador («La página … dice»).
  window.alert = t => message(String(t));
  window.CraftTablet = {download, message, key, back() {
    const opened = document.querySelector('dialog[open]');
    if (opened) { opened.close(); return; }
    if (panel && !panel.hidden) { panel.hidden = true; return; }
    key('Escape');
    const now = performance.now();
    if (backTime && now - backTime < 2000) exitDlg.showModal();
    backTime = now;
  }};
  function setup() {
    const st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);
    msgDlg = dialog('<p></p><button data-close>Aceptar</button>');
    exitDlg = dialog('<p>¿Salir de la app?</p><button id="craft-exit">Salir</button> <button data-close>Cancelar</button>');
    exitDlg.querySelector('#craft-exit').onclick = () => window.AndroidCraft && AndroidCraft.exit();
    const fab = document.createElement('button'); fab.id = 'craft-fab'; fab.textContent = '⌨'; fab.title = 'Atajos';
    panel = document.createElement('div'); panel.id = 'craft-panel'; panel.hidden = true;
    const keys = [['Esc','Escape'],['Enter','Enter'],['Deshacer','z',{ctrlKey:true}],['Rehacer','z',{ctrlKey:true,shiftKey:true}],
      ['Abrir','o',{ctrlKey:true}],['Guardar','s',{ctrlKey:true}],['Copiar','c',{ctrlKey:true}],['Pegar','v',{ctrlKey:true}],
      ['Supr','Delete'],['Sel. todo','a',{ctrlKey:true}]];
    for (const [label, k, mods] of keys) {
      const b = document.createElement('button'); b.textContent = label;
      b.onclick = () => key(k, mods || {}); panel.appendChild(b);
    }
    const kb = document.createElement('button'); kb.textContent = 'Teclado';
    kb.onclick = () => {
      const f = document.querySelector('input,textarea') || canvas();
      if (f) f.focus(); window.AndroidCraft && AndroidCraft.keyboard();
    };
    const hide = document.createElement('button'); hide.textContent = 'Ocultar ⌨';
    hide.onclick = () => { panel.hidden = true; fab.style.display = 'none'; setTimeout(() => fab.style.display = '', 60000); };
    panel.append(kb, hide);
    fab.onclick = () => { panel.hidden = !panel.hidden; };
    for (const el of [fab, panel]) el.addEventListener('pointerdown', e => { if (e.target.closest('button')) e.preventDefault(); });
    document.body.append(panel, fab);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', setup); else setup();
})();
