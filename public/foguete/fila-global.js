// Fila única global compartilhada entre todos os MVPs do Foguete
// localStorage -> compartilhado entre páginas HTML do mesmo origin
(function () {
  const KEY = 'foguete_fila_global_v1';

  const MODULOS = {
    'index.html':                { label: 'Passagem',     icon: '✈️' },
    'hospedagem.html':           { label: 'Hospedagem',   icon: '🏨' },
    'carro.html':                { label: 'Carro',        icon: '🚗' },
    'rodo-trem.html':            { label: 'Rodo/Trem',    icon: '🚌' },
    'passeio-ingresso.html':     { label: 'Passeio',      icon: '🎟️' },
    'assento-bagagem.html':      { label: 'Assento/Bag',  icon: '💺' },
    'remarcacao-reembolso.html': { label: 'Remarc/Reemb', icon: '🔄' },
    'gestao-ub.html':            { label: 'Gestão UB',    icon: '🛠️' }
  };

  function load() {
    try {
      const raw = localStorage.getItem(KEY);
      return raw ? JSON.parse(raw) : [];
    } catch (e) { console.warn('[fila-global load]', e); return []; }
  }
  function save(arr) {
    try { localStorage.setItem(KEY, JSON.stringify(arr)); }
    catch (e) { console.warn('[fila-global save]', e); }
  }

  function list(moduloAtual) {
    const arr = load();
    arr.sort((a, b) => (a.criadoEm || '').localeCompare(b.criadoEm || ''));
    return arr.map(it => ({
      ...it,
      _meuModulo: moduloAtual === it.modulo,
      _meta: MODULOS[it.modulo] || { label: it.modulo, icon: '📋' }
    }));
  }

  function add(item) {
    const arr = load();
    if (!item.id) item.id = 'F' + Date.now() + Math.random().toString(36).slice(2, 7);
    if (!item.criadoEm) item.criadoEm = new Date().toISOString();
    arr.push(item);
    save(arr);
    return item;
  }

  function update(id, patch) {
    const arr = load();
    const i = arr.findIndex(x => x.id === id);
    if (i < 0) return null;
    arr[i] = { ...arr[i], ...patch, atualizadoEm: new Date().toISOString() };
    save(arr);
    return arr[i];
  }

  function remove(id) {
    const arr = load().filter(x => x.id !== id);
    save(arr);
  }

  function get(id) {
    return load().find(x => x.id === id) || null;
  }

  function count() { return load().filter(x => x.statusExec !== 'executado').length; }
  function countTotal() { return load().length; }

  // Pendentes e executadas (com filtro de data) — usar no template de fila
  function pendentes(moduloAtual) {
    return list(moduloAtual).filter(x => x.statusExec !== 'executado');
  }
  function executadas(moduloAtual, { from, to } = {}) {
    const arr = list(moduloAtual).filter(x => x.statusExec === 'executado');
    if (!from && !to) return arr;
    return arr.filter(x => {
      const dt = (x.dataExec || '').slice(0,10);
      if (from && dt < from) return false;
      if (to && dt > to) return false;
      return true;
    });
  }
  function hojeISO() { return new Date().toISOString().slice(0,10); }

  // Navega pro módulo correto pra executar/editar um item que não é do módulo atual
  function abrirEm(item, acao = 'exec') {
    const q = new URLSearchParams();
    q.set(acao + 'Id', item.id);
    if (item.params) {
      Object.entries(item.params).forEach(([k, v]) => q.set(k, v));
    }
    location.href = item.modulo + '?' + q.toString();
  }

  // Sincroniza com Supabase: remove da fila local os itens que não existem mais no backend.
  // Isso permite apagar remotamente (via script/curl) e o Foguete reflete em até 10s.
  async function sincronizarComSupabase() {
    try {
      if (!window.fogueteSb || typeof window.fogueteSb.listarLancamentos !== 'function') return;
      const backend = await window.fogueteSb.listarLancamentos({ limit: 500 });
      if (!Array.isArray(backend)) return;
      const idsBackend = new Set(backend.map(x => x.fila_local_id).filter(Boolean));
      const atual = load();
      // Remove da fila local qualquer item que tem dbId (foi salvo no backend) mas sumiu de lá
      const antesLen = atual.length;
      const novo = atual.filter(x => {
        if (!x.dbId && !idsBackend.has(x.id)) return true;
        return idsBackend.has(x.id);
      });
      if (novo.length !== antesLen) {
        save(novo);
        console.log(`[fila-global] sync: removidos ${antesLen - novo.length} itens apagados no backend`);
        window.dispatchEvent(new CustomEvent('foguete:fila-mudou'));
      }
    } catch (e) { console.warn('[fila-global] sincronizarComSupabase:', e); }
  }

  // Auto-sync: a cada 10s e também ao focar a aba
  if (typeof window !== 'undefined') {
    setInterval(sincronizarComSupabase, 10000);
    window.addEventListener('focus', sincronizarComSupabase);
  }

  // Reset total — pra ser chamado via console ou botão admin
  function resetTotal() { save([]); window.dispatchEvent(new CustomEvent('foguete:fila-mudou')); }

  window.fogueteFilaGlobal = { list, add, update, remove, get, count, countTotal, pendentes, executadas, hojeISO, abrirEm, MODULOS, sincronizarComSupabase, resetTotal };
})();
