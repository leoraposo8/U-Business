// Calcula AR Custo Direto + AS Lucro Bruto para qualquer linha da planilha.
// Fórmula espelhada da planilha r4137+ da Vendas e Vendas 2027.
// Uso: window.calcARAS(linha) → muta a linha com AR/AS preenchidos.
(function () {
  const AH_NAC = 0.9725;
  const AH_INT = 0.961;

  function n(v) { return Number(v) || 0; }

  function calcARAS(linha) {
    if (!linha) return linha;
    const ak = linha['AK Tipo Compra'];
    const nacInt = linha['AD NAC/INTERNAC'];
    const R = n(linha['R Valor']);
    const AA = n(linha['AA Milhas']);
    const AB = n(linha['AB Custo/1000']);
    const AC = n(linha['AC Taxas'] || linha['AC Taxas/Custo']);
    const AE = n(linha['AE RAV']);
    const AF = n(linha['AF Incentivo']);
    const AH = n(linha['AH Markup']);

    let AR = 0;
    if (ak === 'Milhas') {
      AR = AC + AB * AA / 1000;
    } else if (ak === 'Site direto') {
      AR = linha['AI Conta/Fornec'] === 'Cliente' || linha['AI Conta'] === 'Cliente' ? 0 : AC;
    } else if (!nacInt) {
      AR = AC;
    } else if (nacInt === 'NAC') {
      AR = R - AH_NAC * AE - AF - AH;
    } else if (nacInt === 'INTERNAC') {
      AR = R - AE * AH_INT - AF - AH;
    } else if (nacInt === 'TREND') {
      AR = R - AE - AF - AH;
    } else {
      AR = AC;
    }

    linha['AR Custo Direto'] = Number(AR.toFixed(2));
    linha['AS Lucro Bruto']  = Number((R - AR).toFixed(2));
    return linha;
  }

  window.calcARAS = calcARAS;

  // Divide as colunas visíveis da linha em 2 metades pra exibir lado a lado (desktop).
  // Retorna { esq: [[k,v], …], dir: [[k,v], …] }
  // Schema fixo: todas as colunas que o expand sempre mostra, de C a AK + AR + AS
  const COLUNAS_PADRAO = [
    'C Fechamento','D ID Foguete','E Contratante','F Check in','G CPF/CNPJ','H Vendedor',
    'I Passageiro','J ITEM','K QUANT','L LOC','M Origem','N Destino','O Cia','P Ida','Q Volta',
    'R Valor','S Data Emissão','T Data Pgto','U Total Recebido','V Em aberto','W Em dia?',
    'X Parcelas','Y Forma','Z Cartão/Comissão',
    'AA Milhas','AB Custo/1000','AC Taxas','AD NAC/INTERNAC','AE RAV','AF Incentivo',
    'AG Comissão','AH Markup','AI Conta','AJ Portal','AK Tipo Compra',
    'Cartão UB','AR Custo Direto','AS Lucro Bruto'
  ];

  function splitLinha(linha) {
    if (!linha) return { esq: [], dir: [] };
    // Mapa case-insensível / aliases: AC Taxas ≡ AC Taxas/Custo; AI Conta ≡ AI Conta/Fornec
    const ALIASES = {
      'AC Taxas': ['AC Taxas/Custo'],
      'AI Conta': ['AI Conta/Fornec']
    };
    const visiveis = COLUNAS_PADRAO.map(k => {
      let v = linha[k];
      if ((v === undefined) && ALIASES[k]) {
        for (const a of ALIASES[k]) if (linha[a] !== undefined) { v = linha[a]; break; }
      }
      return [k, v == null ? '' : v];
    });
    const meio = Math.ceil(visiveis.length / 2);
    return { esq: visiveis.slice(0, meio), dir: visiveis.slice(meio) };
  }
  window.splitLinha = splitLinha;

  // Gera próximo ID de foguete (col D): YYYYMMDD + 3 dígitos sequenciais.
  // Conta quantos itens do dia já estão na fila global + 1.
  function gerarIdFoguete() {
    const d = new Date();
    const data = `${d.getFullYear()}${String(d.getMonth()+1).padStart(2,'0')}${String(d.getDate()).padStart(2,'0')}`;
    let seq = 1;
    try {
      const fila = JSON.parse(localStorage.getItem('foguete_fila_global_v1')||'[]');
      const doDia = fila.filter(it => {
        const idD = String(it?.novaLinha?.['D ID Foguete']||'');
        return idD.startsWith(data);
      });
      seq = doDia.length + 1;
    } catch (e) { /* ignora */ }
    return Number(data + String(seq).padStart(3,'0'));
  }
  window.gerarIdFoguete = gerarIdFoguete;

  // REGRA MÁXIMA das colunas AA..AH — aplica conforme AK Tipo Compra.
  // Milhas: AA/AB/AC preenchidas · Site direto: só AC · Consolidadora: AD/AE/AF/AH (AG eventual).
  // AF Incentivo só em passagem (PASSAGEM AÉREA, REMARCAÇÃO, REEMBOLSO) — outros itens: '' mesmo em Consolidadora.
  function aplicarRegraMaxima(linha) {
    if (!linha) return linha;
    const ak = linha['AK Tipo Compra'];
    const item = (linha['J ITEM']||'').toUpperCase();
    const ehPassagem = item === 'PASSAGEM AÉREA' || item === 'REMARCAÇÃO' || item === 'REEMBOLSO';
    const setVazio = ks => ks.forEach(k => {
      if (k in linha) linha[k] = '';
      // Aliases
      if (k === 'AC Taxas' && 'AC Taxas/Custo' in linha) linha['AC Taxas/Custo'] = '';
    });
    if (ak === 'Milhas') {
      setVazio(['AD NAC/INTERNAC','AE RAV','AF Incentivo','AG Comissão','AH Markup']);
    } else if (ak === 'Site direto') {
      setVazio(['AA Milhas','AB Custo/1000','AD NAC/INTERNAC','AE RAV','AF Incentivo','AG Comissão','AH Markup']);
    } else if (ak === 'Consolidadora') {
      setVazio(['AA Milhas','AB Custo/1000','AC Taxas']);
      if (!ehPassagem) setVazio(['AF Incentivo']);
    }
    return linha;
  }
  window.aplicarRegraMaxima = aplicarRegraMaxima;

  // Marca campos com "(execução)" quando ainda não têm valor real e dependem da execução.
  // Útil pra preview da demanda — Leo quer ver o que falta.
  const CAMPOS_EXEC_PADRAO = ['D ID Foguete','L LOC','S Data Emissão','T Data Pgto','U Total Recebido'];
  function marcarExecucaoPendentes(linha, extras = []) {
    if (!linha) return linha;
    const campos = [...CAMPOS_EXEC_PADRAO, ...extras];
    for (const k of campos) {
      const v = linha[k];
      if (v === '' || v == null) linha[k] = '(execução)';
    }
    return linha;
  }
  window.marcarExecucaoPendentes = marcarExecucaoPendentes;

  // Pipeline único chamado no final da DEMANDA de todos os MVPs:
  // 1) limpa campos reservados pra execução, 2) aplica regra máxima AA..AH,
  // 3) calcula AR/AS e 4) marca "(execução)" nos pendentes.
  function finalizarLinhaDemanda(linha, opts = {}) {
    if (!linha) return linha;
    // D ID Foguete, Cartão UB e similares ficam pra execução
    linha['D ID Foguete'] = '';
    if (opts.exigeCartao && (!linha['Cartão UB'] || linha['Cartão UB'] === '')) {
      linha['Cartão UB'] = '';  // vira "(execução)" via marcarExec
    }
    aplicarRegraMaxima(linha);
    calcARAS(linha);
    const extras = [];
    if (opts.exigeCartao) extras.push('Cartão UB');
    if (opts.aguardaExecPax) extras.push('I Passageiro');
    marcarExecucaoPendentes(linha, extras);
    return linha;
  }
  window.finalizarLinhaDemanda = finalizarLinhaDemanda;

  // Pipeline chamado no CONFIRMAR EXECUÇÃO: gera D real, atualiza C se virou meia-noite,
  // recalcula V (= R − U), limpa qualquer "(execução)" residual onde já veio valor,
  // reaplica regra máxima e AR/AS.
  function finalizarLinhaExecucao(linha) {
    if (!linha) return linha;
    linha['D ID Foguete'] = gerarIdFoguete();
    linha['C Fechamento'] = new Date().toLocaleDateString('pt-BR',{month:'2-digit',year:'numeric'});
    // V = R − U (quando U vem preenchido na execução)
    const R = Number(linha['R Valor'] || 0);
    const U = Number(linha['U Total Recebido'] || 0);
    if (linha['U Total Recebido'] !== '' && linha['U Total Recebido'] != null) {
      linha['V Em aberto'] = Number((R - U).toFixed(2));
    } else {
      linha['V Em aberto'] = R;
    }
    // Limpa "(execução)" residual em campos ainda não preenchidos (mostra vazio)
    for (const k of CAMPOS_EXEC_PADRAO) {
      if (linha[k] === '(execução)') linha[k] = '';
    }
    if (linha['Cartão UB'] === '(execução)') linha['Cartão UB'] = '';
    if (linha['I Passageiro'] === '(execução)') linha['I Passageiro'] = '';
    aplicarRegraMaxima(linha);
    calcARAS(linha);
    return linha;
  }
  window.finalizarLinhaExecucao = finalizarLinhaExecucao;
})();
