// ═══════════════════════════════════════════════════════════════
//  Foguete — cliente Supabase compartilhado
//  Importar via <script type="module"> nos HTMLs
// ═══════════════════════════════════════════════════════════════

import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm';

const SUPABASE_URL = 'https://nraxednchhjigwqaxbdu.supabase.co';
const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_IIf2iBiWlWCIcTyT9R6jug_RJVu6EjT';

export const sb = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY);

// ─── Helpers de listas auxiliares ────────────────────────────────

export async function getContratantes() {
  const { data, error } = await sb
    .from('foguete_contratantes')
    .select('id, nome, sobrenome, cpf_cnpj, tipo, data_nascimento, telefone, email')
    .eq('ativo', true)
    .order('nome')
    .limit(5000);
  if (error) { console.error('[getContratantes]', error); return []; }
  return data;
}

export async function getFornecedores() {
  const { data, error } = await sb
    .from('foguete_fornecedores')
    .select('nome, tipo')
    .eq('ativo', true)
    .order('nome');
  if (error) { console.error('[getFornecedores]', error); return []; }
  return data;
}

export async function getCartoesUb() {
  const { data, error } = await sb
    .from('foguete_cartoes_ub')
    .select('apelido, taxa_padrao')
    .eq('ativo', true)
    .order('apelido');
  if (error) { console.error('[getCartoesUb]', error); return []; }
  return data;
}

export async function getItensPp() {
  const { data, error } = await sb
    .from('foguete_itens_pp')
    .select('nome, ordem')
    .eq('ativo', true)
    .order('ordem');
  if (error) { console.error('[getItensPp]', error); return []; }
  return data;
}

// ─── Mutações ──────────────────────────────────────────────────

export async function atualizarContratanteDoc(nome, cpf_cnpj) {
  if (!nome || !cpf_cnpj) return;
  const { error } = await sb
    .from('foguete_contratantes')
    .update({ cpf_cnpj })
    .eq('nome', nome);
  if (error) console.error('[atualizarContratanteDoc]', error);
}

export async function atualizarContratante(id, campos) {
  if (!id || !campos || !Object.keys(campos).length) return;
  const { error } = await sb
    .from('foguete_contratantes')
    .update(campos)
    .eq('id', id);
  if (error) console.error('[atualizarContratante]', error);
}

export async function criarContratante({ nome, cpf_cnpj }) {
  if (!nome) return null;
  const { data, error } = await sb
    .from('foguete_contratantes')
    .insert({ nome, cpf_cnpj: cpf_cnpj || null })
    .select()
    .single();
  if (error) { console.error('[criarContratante]', error); return null; }
  return data;
}

// ─── Lançamentos ───────────────────────────────────────────────

// Cria/atualiza um lançamento. Se passar id, faz update parcial (só os campos enviados); senão insert.
export async function salvarLancamento(payload) {
  const CAMPOS = [
    'proposta_id','id_foguete','fechamento','etapa','tipo_item',
    'controle_interno',
    'linha','dados_demanda','dados_execucao',
    'criado_por_email','criado_por_nome',
    // workflow
    'mvp_origem','fila_local_id','status_exec','executado_em',
    'lancamento_pai_id',
    // dados do reembolso
    'multa_abatida','comentario_ac',
    // evidências
    'bilhete_url','comprovante_url',
    // sync bidirecional
    'sync_planilha','linha_planilha','linha_excel','aba_excel','sincronizado_em',
    'revisado_manualmente','revisado_em','revisado_por','revisao_notas',
    // dashboard
    'lucro_bruto',
    // bilhete gerado pelo foguete (json pro gerador_bilhete.py)
    'dados_bilhete'
  ];
  // Enriquecimento automático: tudo que dá pra inferir, inferir aqui
  // (evita repetir em 8 MVPs)
  if (payload.__item) {
    const it = payload.__item;
    if (payload.fila_local_id === undefined) payload.fila_local_id = it.id || null;
    if (payload.lancamento_pai_id === undefined && it.lancamentoPaiId) payload.lancamento_pai_id = it.lancamentoPaiId;
    if (payload.multa_abatida === undefined && it.multaAbatida !== undefined) payload.multa_abatida = it.multaAbatida;
    delete payload.__item;
  }
  if (payload.linha) {
    const l = payload.linha;
    if (payload.lucro_bruto === undefined && l['AS Lucro Bruto'] != null && l['AS Lucro Bruto'] !== '') {
      payload.lucro_bruto = Number(l['AS Lucro Bruto']);
    }
    if (payload.fechamento === undefined && l['C Fechamento']) {
      payload.fechamento = l['C Fechamento'];
    }
    if (payload.id_foguete === undefined && l['D ID Foguete'] && l['D ID Foguete'] !== '(execução)') {
      payload.id_foguete = String(l['D ID Foguete']);
    }
    if (payload.tipo_item === undefined && l['J ITEM']) {
      payload.tipo_item = l['J ITEM'];
    }
    if (payload.multa_abatida === undefined && l['_multaAbatida'] !== undefined) {
      payload.multa_abatida = l['_multaAbatida'];
    }
    if (payload.comentario_ac === undefined && l['_comentarioAC']) {
      payload.comentario_ac = l['_comentarioAC'];
    }
  }
  if (payload.mvp_origem === undefined) {
    payload.mvp_origem = (location.pathname.split('/').pop() || 'index.html').toLowerCase();
  }
  if (payload.etapa === 'execucao') {
    if (payload.status_exec === undefined) payload.status_exec = 'executado';
    if (payload.executado_em === undefined) payload.executado_em = new Date().toISOString();
  } else if (payload.etapa === 'demanda') {
    if (payload.status_exec === undefined) payload.status_exec = 'pendente';
  }
  if (payload.id) {
    // UPDATE parcial: só manda o que veio
    const row = {};
    for (const k of CAMPOS) if (k in payload) row[k] = payload[k];
    const { data, error } = await sb
      .from('foguete_lancamentos')
      .update(row)
      .eq('id', payload.id)
      .select()
      .single();
    if (error) { console.error('[salvarLancamento update]', error); return null; }
    return data;
  }
  // Fallback: execução sem id mas com fila_local_id — tenta UPDATE pelo fila_local_id
  if (payload.etapa === 'execucao' && payload.fila_local_id) {
    const row = {};
    for (const k of CAMPOS) if (k in payload) row[k] = payload[k];
    const { data, error } = await sb
      .from('foguete_lancamentos')
      .update(row)
      .eq('fila_local_id', payload.fila_local_id)
      .select();
    if (error) { console.error('[salvarLancamento update by fila_local_id]', error); }
    else if (data && data.length > 0) return data[0];
    // se não achou pelo fila_local_id, cai pro INSERT
  }
  // INSERT: só manda o que foi definido (evita enviar colunas inexistentes)
  const row = {};
  for (const k of CAMPOS) if (payload[k] !== undefined) row[k] = payload[k];
  if (row.etapa === undefined) row.etapa = 'demanda';
  if (row.linha === undefined) row.linha = {};
  if (row.status_exec === undefined) row.status_exec = 'pendente';
  if (row.sync_planilha === undefined) row.sync_planilha = 'pendente';
  const { data, error } = await sb
    .from('foguete_lancamentos')
    .insert(row)
    .select()
    .single();
  if (error) { console.error('[salvarLancamento insert]', error); return null; }
  return data;
}

// Busca o dados_bilhete (JSON) de uma linha executada, pelo fila_local_id.
// Usado pra regerar o PDF do bilhete depois da execução.
export async function dadosBilhetePorFilaLocal(filaLocalId) {
  if (!filaLocalId) return null;
  const { data, error } = await sb
    .from('foguete_lancamentos')
    .select('dados_bilhete')
    .eq('fila_local_id', filaLocalId)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) { console.error('[dadosBilhetePorFilaLocal]', error); return null; }
  return data ? data.dados_bilhete : null;
}

export async function listarLancamentos({ etapa, limit = 50 } = {}) {
  let q = sb.from('foguete_lancamentos').select('*').order('created_at', { ascending: false }).limit(limit);
  if (etapa) q = q.eq('etapa', etapa);
  const { data, error } = await q;
  if (error) { console.error('[listarLancamentos]', error); return []; }
  return data;
}

// ─── Helper agregador ──────────────────────────────────────────
// Carrega todas as listas e popula as propriedades correspondentes no contexto Alpine
// (só preenche o que existir — cada MVP tem um subconjunto)
export async function carregarListas(ctx) {
  const [c, f, ca, i] = await Promise.all([
    getContratantes(), getFornecedores(), getCartoesUb(), getItensPp()
  ]);
  if ('contratantesCadastrados' in ctx) ctx.contratantesCadastrados = c.map(x => (x.nome + ' ' + (x.sobrenome || '')).trim());
  if ('fornecedoresCadastrados' in ctx) ctx.fornecedoresCadastrados = f.map(x => x.nome);
  if ('cartoesCadastrados' in ctx) ctx.cartoesCadastrados = ca.map(x => x.apelido);
  if ('cartoesUb' in ctx) ctx.cartoesUb = ca; // nome alternativo
  if ('itensPp' in ctx) ctx.itensPp = i.map(x => x.nome);
  // index.html usa baseClientes com objetos {nome, doc, agenciaParceira}
  if ('baseClientes' in ctx) {
    const contratantes = c.map(x => ({
      id: x.id,
      nome: (x.nome + ' ' + (x.sobrenome || '')).trim(),
      doc: x.cpf_cnpj || '',
      tipo: x.tipo || null,
      dataNasc: x.data_nascimento || '',
      telefone: x.telefone || '',
      email: x.email || '',
      agenciaParceira: false,
    }));
    const parceiros = f
      .filter(x => x.tipo === 'agencia_parceira')
      .map(x => ({ nome: x.nome, doc: '', agenciaParceira: true }));
    ctx.baseClientes = [...contratantes, ...parceiros];
  }
}

// Espera supabase-client carregar (o <script type="module"> é async)
export function esperarSupabase(timeout = 5000) {
  return new Promise((resolve, reject) => {
    const t0 = Date.now();
    const check = () => {
      if (window.fogueteSb) resolve();
      else if (Date.now() - t0 > timeout) reject(new Error('timeout supabase-client'));
      else setTimeout(check, 30);
    };
    check();
  });
}

// ─── Helper: montar payload completo a partir da novaLinha + item da fila ──
// Usado pelos 8 MVPs pra evitar repetir mapeamento em cada aprovarDemanda/confirmarExecucao.
export function montarPayload({
  etapa,                // 'demanda' | 'execucao'
  novaLinha,            // objeto com as 37 colunas C..AS
  filaItem,             // {id, modulo, params, dadosDemanda, dadosExecucao, dbId, ...}
  mvp,                  // nome do html (index.html, hospedagem.html, ...) — fallback: location.pathname
  controleInterno,      // bool
  propostaId,           // url/id do PDF/print
  bilheteUrl,           // url do print da emissão (execução)
  comprovanteUrl,       // url do comprovante de pgto
  lancamentoPaiId,      // uuid do DB (reembolso/remarcação → emissão original)
  usuarioEmail,
  usuarioNome
}) {
  const linha = novaLinha || {};
  const pay = {
    etapa,
    linha,
    tipo_item: linha['J ITEM'] || filaItem?.params?.itemTipo || null,
    id_foguete: linha['D ID Foguete'] && linha['D ID Foguete'] !== '(execução)' ? String(linha['D ID Foguete']) : null,
    fechamento: linha['C Fechamento'] || null,
    controle_interno: !!controleInterno,
    proposta_id: propostaId || filaItem?.propostaId || null,
    bilhete_url: bilheteUrl || null,
    comprovante_url: comprovanteUrl || null,
    lancamento_pai_id: lancamentoPaiId || filaItem?.lancamentoPaiId || null,
    multa_abatida: linha['_multaAbatida'] ?? filaItem?.multaAbatida ?? null,
    comentario_ac: linha['_comentarioAC'] || null,
    mvp_origem: mvp || (location.pathname.split('/').pop() || 'index.html'),
    fila_local_id: filaItem?.id || null,
    dados_demanda: filaItem?.dadosDemanda || null,
    dados_execucao: filaItem?.dadosExecucao || null,
    criado_por_email: usuarioEmail || null,
    criado_por_nome: usuarioNome || null,
    status_exec: etapa === 'execucao' ? 'executado' : 'pendente',
    executado_em: etapa === 'execucao' ? new Date().toISOString() : null
  };
  if (filaItem?.dbId) pay.id = filaItem.dbId;
  return pay;
}

// Torna disponível no escopo global pra uso dentro de x-data (Alpine)
window.fogueteSb = {
  sb,
  getContratantes, getFornecedores, getCartoesUb, getItensPp,
  carregarListas, esperarSupabase,
  atualizarContratanteDoc, atualizarContratante, criarContratante,
  salvarLancamento, listarLancamentos, dadosBilhetePorFilaLocal,
  montarPayload
};
