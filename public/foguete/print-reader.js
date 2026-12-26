// Leitor de print da Reserva Fácil via IA (mesmo endpoint do travel/PJ).
// POST multipart pra /proposta-api/interpretar-print → retorna { campos: {...} }.
// Expõe window.FoguetePrintReader com:
//   - interpretarPrint(file)            → Promise<campos>
//   - camposParaDadosPrint(campos, pax) → patch pra dadosPrint do index A2
//   - montarDropzone({ onCampos, label }) → cria o elemento HTML pronto
//   - installPasteGlobal(callback)      → escuta Ctrl+V na página inteira

(function () {
  const API_BASE = '/proposta-api';
  const API_KEY_HEADER = 'X-API-Key';

  function parseNum(s) {
    if (s === '' || s == null) return null;
    const n = parseFloat(String(s).replace(/\s/g, '').replace(/\.(?=\d{3}(\D|$))/g, '').replace(',', '.'));
    return Number.isNaN(n) ? null : n;
  }
  function ddmmaaToIso(s) {
    if (!s) return '';
    const m = String(s).trim().match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})$/);
    if (!m) return '';
    let [_, d, mo, y] = m;
    if (y.length === 2) y = '20' + y;
    return `${y.padStart(4, '0')}-${mo.padStart(2, '0')}-${d.padStart(2, '0')}`;
  }

  async function interpretarPrint(file, opts) {
    opts = opts || {};
    if (!file) throw new Error('Nenhum arquivo');
    const fd = new FormData();
    fd.append('file', file);
    const ctrl = new AbortController();
    const timeoutMs = opts.timeoutMs || 90000;
    const tHandle = setTimeout(() => ctrl.abort(), timeoutMs);
    try {
      console.log('[print-reader] enviando', file.name, file.size, 'bytes');
      const res = await fetch(`${API_BASE}/interpretar-print`, { method: 'POST', body: fd, signal: ctrl.signal });
      if (!res.ok) {
        let msg = `Erro ${res.status}`;
        try { const j = await res.json(); if (j.detail) msg += ` · ${j.detail}`; } catch {}
        throw new Error(msg);
      }
      const data = await res.json();
      console.log('[print-reader] campos', data.campos);
      return data.campos || {};
    } catch (e) {
      if (e.name === 'AbortError') throw new Error('Timeout (>90s)');
      throw e;
    } finally {
      clearTimeout(tHandle);
    }
  }

  // Converte os `campos` da IA pro formato dadosPrint do index (step A2).
  // paxCount: se != null, usa pra decidir se tem volta.
  function camposParaDadosPrint(campos, paxCount) {
    const patch = {};
    if (!campos) return patch;

    if (campos.cia) patch.cia = campos.cia;

    const trechos = Array.isArray(campos.trechos) ? campos.trechos : [];
    if (trechos.length > 0) {
      const primeiro = trechos[0];
      const ultimo = trechos[trechos.length - 1];
      patch.origem = primeiro.origem || '';
      patch.ida = ddmmaaToIso(primeiro.data);
      // Se só 1 trecho: destino = destino do primeiro, sem volta.
      // Se 2+ trechos: destino = destino do primeiro (ida simples) OU se a rota volta pra origem é ida+volta.
      if (trechos.length === 1) {
        patch.destino = primeiro.destino || '';
      } else {
        // heurística: se o último destino == primeiro origem, é ida+volta
        if (ultimo.destino && primeiro.origem && ultimo.destino.toUpperCase() === primeiro.origem.toUpperCase()) {
          // ida+volta: destino = o ponto mais distante (meio do array)
          const meio = Math.ceil(trechos.length / 2);
          const idaFim = trechos[meio - 1];
          patch.destino = idaFim ? (idaFim.destino || '') : '';
          // volta = data do próximo trecho após o meio
          const voltaIni = trechos[meio];
          if (voltaIni) patch.volta = ddmmaaToIso(voltaIni.data);
        } else {
          // só ida com escalas
          patch.destino = ultimo.destino || '';
        }
      }
    }

    // Tarifa e taxas
    const tarifa = parseNum(campos.tarifa);
    const taxas = parseNum(campos.taxas);
    const cambio = parseNum(campos.cambio) || 1;
    if (tarifa != null) patch.tarifa = tarifa * cambio;
    if (taxas != null) patch.taxEmbarque = taxas * cambio;

    // Pax
    if (campos.pax != null) {
      const q = parseInt(campos.pax, 10);
      if (!Number.isNaN(q) && q > 0) patch.quant = q;
    } else if (paxCount) {
      patch.quant = paxCount;
    }

    return patch;
  }

  // Cria um elemento HTML pronto. Chama onCampos(campos) quando IA retornar.
  // opts: { onCampos, label?, labelLendo?, classExtra? }
  function montarDropzone(opts) {
    const onCampos = opts.onCampos || (() => {});
    const label = opts.label || 'Ler print da reserva (RF): clique aqui e cole, ou arraste a imagem';
    const labelLendo = opts.labelLendo || 'Lendo o print…';
    const wrap = document.createElement('div');
    wrap.className = 'foguete-print-dropzone-wrap';
    wrap.innerHTML = `
      <input type="file" accept="image/*" style="display:none">
      <div class="foguete-print-dropzone" tabindex="0" role="button"
           style="border:2px dashed #c4b5fd;border-radius:0.75rem;padding:1rem;text-align:center;cursor:pointer;background:#faf5ff;color:#6d28d9;font-size:0.875rem;transition:all 0.15s">
        <span class="foguete-print-dropzone-label">✨ ${label}</span>
      </div>
      <p class="foguete-print-dropzone-erro" style="color:#b91c1c;font-size:0.75rem;margin-top:0.25rem;display:none"></p>
    `;
    if (opts.classExtra) wrap.classList.add(opts.classExtra);
    const fileInput = wrap.querySelector('input[type=file]');
    const dz = wrap.querySelector('.foguete-print-dropzone');
    const lbl = wrap.querySelector('.foguete-print-dropzone-label');
    const err = wrap.querySelector('.foguete-print-dropzone-erro');
    let lendo = false;
    async function ler(file) {
      if (!file || lendo) return;
      lendo = true;
      err.style.display = 'none';
      lbl.textContent = `⏳ ${labelLendo}`;
      dz.style.opacity = '0.6';
      let campos;
      try {
        campos = await interpretarPrint(file);
      } catch (e) {
        console.error('[print-reader] falhou', e);
        err.textContent = 'Falhou: ' + (e.message || 'desconhecido');
        err.style.display = 'block';
        lbl.textContent = `✨ ${label}`;
        lendo = false;
        dz.style.opacity = '1';
        return;
      }
      // IA respondeu — label vai pro OK antes de aplicar (se onCampos jogar, UI fica OK)
      lbl.textContent = `✅ Print lido! Confira os campos.`;
      dz.style.opacity = '1';
      lendo = false;
      setTimeout(() => { lbl.textContent = `✨ ${label}`; }, 2500);
      try {
        onCampos(campos);
      } catch (e) {
        console.error('[print-reader] onCampos jogou', e);
        err.textContent = 'IA leu mas falhou ao preencher: ' + (e.message || 'desconhecido');
        err.style.display = 'block';
      }
    }
    dz.addEventListener('click', () => fileInput.click());
    fileInput.addEventListener('change', (ev) => {
      const f = ev.target.files && ev.target.files[0];
      if (f) ler(f);
      ev.target.value = '';
    });
    dz.addEventListener('dragover', (ev) => { ev.preventDefault(); dz.style.background = '#ede9fe'; });
    dz.addEventListener('dragleave', () => { dz.style.background = '#faf5ff'; });
    dz.addEventListener('drop', (ev) => {
      ev.preventDefault(); dz.style.background = '#faf5ff';
      const f = ev.dataTransfer && ev.dataTransfer.files && ev.dataTransfer.files[0];
      if (f) ler(f);
    });
    dz.addEventListener('paste', (ev) => {
      const items = ev.clipboardData && ev.clipboardData.items;
      if (!items) return;
      for (let i = 0; i < items.length; i++) {
        const it = items[i];
        if (it.type && it.type.indexOf('image') === 0) {
          const f = it.getAsFile();
          if (f) { ev.preventDefault(); ler(f); return; }
        }
      }
    });
    wrap._ler = ler;
    return wrap;
  }

  // Escuta Ctrl+V na janela inteira. Chama callback(file) quando o clipboard
  // tem imagem — mesmo quando o foco está em um input (porque print não é texto).
  function installPasteGlobal(callback) {
    function onPaste(ev) {
      const items = ev.clipboardData && ev.clipboardData.items;
      if (!items) return;
      for (let i = 0; i < items.length; i++) {
        const it = items[i];
        if (it.type && it.type.indexOf('image') === 0) {
          const f = it.getAsFile();
          if (f) { ev.preventDefault(); callback(f); return; }
        }
      }
    }
    document.addEventListener('paste', onPaste);
    return () => document.removeEventListener('paste', onPaste);
  }

  window.FoguetePrintReader = {
    interpretarPrint,
    camposParaDadosPrint,
    montarDropzone,
    installPasteGlobal,
  };
})();
