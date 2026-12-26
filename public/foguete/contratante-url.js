// ═══════════════════════════════════════════════════════════════
//  Foguete — helper pra ler contratante vindo do passo 0 (index.html)
//  Uso no init() de cada MVP:
//    const u = window.FogueteContratanteUrl.ler();
//    if (u) { this.contratante = u.nome; this.cpfCnpj = u.cpfCnpjFmt; this.dataNasc = u.dataNasc; this.contratanteFromUrl = true; }
// ═══════════════════════════════════════════════════════════════
(function () {
  function fmtCpfCnpj(s) {
    if (!s) return '';
    const d = s.replace(/\D/g, '');
    if (d.length === 11) return d.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, '$1.$2.$3-$4');
    if (d.length === 14) return d.replace(/(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})/, '$1.$2.$3/$4-$5');
    return s;
  }

  function ler() {
    const p = new URLSearchParams(location.search);
    const id = p.get('contratante_id');
    const nome = p.get('contratante_nome');
    const propId = p.get('proposta_id') || '';
    const propNome = p.get('proposta_nome') || '';
    const semProp = p.get('sem_proposta') === '1';
    // Veio do index se tem nome OU se decidiu proposta (upload ou "sem")
    if (!nome && !propId && !semProp) return null;
    const cpf = p.get('cpf_cnpj') || '';
    return {
      id: id || '',
      nome: nome || '',
      cpfCnpjRaw: cpf,
      cpfCnpjFmt: fmtCpfCnpj(cpf),
      dataNasc: p.get('data_nasc') || '',
      tipo: p.get('tipo') || 'PF',
      controleInterno: p.get('controle_interno') === '1',
      proposta: propId ? { id: propId, nome: propNome, tipo: 'pdf' } : null,
      semProposta: semProp,
    };
  }

  function trocar() {
    location.href = './index.html';
  }

  window.FogueteContratanteUrl = { ler, fmt: fmtCpfCnpj, trocar };
})();
