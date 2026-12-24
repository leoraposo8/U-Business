// ═══════════════════════════════════════════════════════════════
//  Foguete — portão de autenticação
//  Importar DEPOIS do supabase-client.js em cada HTML
//  Exibe overlay de login se usuário não estiver autenticado.
// ═══════════════════════════════════════════════════════════════

(function () {
  const LS_USER_KEY = 'foguete_auth_user_v1';

  // Whitelist temporária — só esses emails conseguem passar do login.
  // Quando criar roles no DB (ex: perfis_foguete), substituir por lookup.
  const EMAILS_PERMITIDOS = new Set([
    'leoraposo@gmail.com',
  ]);

  function emailAutorizado(email) {
    return !!email && EMAILS_PERMITIDOS.has(email.toLowerCase().trim());
  }

  function esperarSb(cb, tentativas = 0) {
    if (window.fogueteSb?.sb) return cb(window.fogueteSb.sb);
    if (tentativas > 200) return console.error('[auth-gate] supabase-client não carregou');
    setTimeout(() => esperarSb(cb, tentativas + 1), 30);
  }

  function injetarEstilos() {
    if (document.getElementById('auth-gate-styles')) return;
    const style = document.createElement('style');
    style.id = 'auth-gate-styles';
    style.textContent = `
      #auth-gate-overlay {
        position: fixed; inset: 0; z-index: 99999;
        background: linear-gradient(135deg, #3B2A6E 0%, #5B2D8E 50%, #C0186A 100%);
        display: flex; align-items: center; justify-content: center;
        font-family: 'DM Sans', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
      }
      #auth-gate-overlay.hidden { display: none; }
      #auth-gate-box {
        background: white; border-radius: 20px; padding: 36px 32px;
        width: min(400px, 92vw); box-shadow: 0 30px 80px rgba(0,0,0,0.3);
        animation: ag-in .25s ease-out;
      }
      @keyframes ag-in { from { transform: translateY(16px); opacity: 0; } to { transform: translateY(0); opacity: 1; } }
      #auth-gate-box .ag-logo {
        text-align: center; margin-bottom: 18px;
      }
      #auth-gate-box .ag-logo-icon {
        width: 56px; height: 56px; border-radius: 50%;
        background: linear-gradient(135deg, #5B2D8E, #C0186A);
        display: inline-grid; place-items: center;
        color: white; font-size: 26px;
        box-shadow: 0 8px 20px rgba(91,45,142,0.3);
      }
      #auth-gate-box h2 {
        font-family: 'Playfair Display', Georgia, serif;
        font-size: 24px; font-weight: 700; text-align: center;
        color: #3B2A6E; margin: 12px 0 4px;
      }
      #auth-gate-box .ag-sub {
        font-size: 13px; color: #6b6578; text-align: center; margin-bottom: 24px;
      }
      #auth-gate-box label {
        display: block; font-size: 12px; font-weight: 600;
        color: #3B2A6E; text-transform: uppercase; letter-spacing: 0.04em;
        margin-bottom: 6px; margin-top: 14px;
      }
      #auth-gate-box input {
        width: 100%; padding: 11px 14px; border: 1.5px solid #e4ddf0;
        border-radius: 10px; font-size: 15px; font-family: inherit;
        background: #faf7ff; transition: border-color .15s, background .15s;
      }
      #auth-gate-box input:focus {
        outline: none; border-color: #5B2D8E; background: white;
      }
      #auth-gate-box button {
        width: 100%; margin-top: 22px; padding: 13px;
        background: #5B2D8E; color: white; border: none;
        border-radius: 10px; font-weight: 700; font-size: 15px;
        cursor: pointer; font-family: inherit;
        transition: background .15s, transform .15s;
      }
      #auth-gate-box button:hover { background: #3B2A6E; transform: translateY(-1px); }
      #auth-gate-box button:disabled { opacity: 0.6; cursor: wait; transform: none; }
      #auth-gate-box .ag-err {
        margin-top: 14px; padding: 10px 12px;
        background: #ffe4ea; color: #c0186a; border-radius: 8px;
        font-size: 13px; text-align: center;
        display: none;
      }
      #auth-gate-box .ag-err.show { display: block; }
      #auth-gate-box .ag-foot {
        margin-top: 20px; text-align: center;
        font-size: 12px; color: #9a94a8;
      }
      /* Botão discreto de sair (após logado) */
      #auth-gate-logout {
        position: fixed; bottom: 16px; right: 16px; z-index: 9998;
        background: rgba(255,255,255,0.9); color: #3B2A6E;
        border: 1px solid #e4ddf0; border-radius: 999px;
        padding: 6px 14px; font-size: 12px; font-weight: 600;
        cursor: pointer; font-family: inherit;
        backdrop-filter: blur(6px);
        transition: background .15s;
      }
      #auth-gate-logout:hover { background: white; }
    `;
    document.head.appendChild(style);
  }

  function construirOverlay() {
    injetarEstilos();
    if (document.getElementById('auth-gate-overlay')) return;
    const div = document.createElement('div');
    div.id = 'auth-gate-overlay';
    div.innerHTML = `
      <div id="auth-gate-box">
        <div class="ag-logo">
          <span class="ag-logo-icon">🚀</span>
        </div>
        <h2>Foguete</h2>
        <div class="ag-sub">Acesso restrito — faça login para continuar</div>

        <label>E-mail</label>
        <input id="ag-email" type="email" placeholder="voce@ubusiness.com.br" autocomplete="username">

        <label>Senha</label>
        <input id="ag-senha" type="password" placeholder="••••••••" autocomplete="current-password">

        <button id="ag-entrar">Entrar</button>
        <div id="ag-err" class="ag-err"></div>
        <div class="ag-foot">U Business · Você de Business</div>
      </div>
    `;
    document.body.appendChild(div);

    const botao = div.querySelector('#ag-entrar');
    const err = div.querySelector('#ag-err');
    const emailInp = div.querySelector('#ag-email');
    const senhaInp = div.querySelector('#ag-senha');

    async function tentarLogin() {
      err.classList.remove('show');
      botao.disabled = true; botao.textContent = 'Entrando…';
      const email = emailInp.value.trim();
      const senha = senhaInp.value;
      try {
        const sb = window.fogueteSb.sb;
        const { data, error } = await sb.auth.signInWithPassword({ email, password: senha });
        if (error) throw error;
        if (!emailAutorizado(data.user.email)) {
          await sb.auth.signOut();
          throw new Error('Este e-mail não tem acesso ao Foguete');
        }
        localStorage.setItem(LS_USER_KEY, JSON.stringify({
          email: data.user.email,
          id: data.user.id,
          at: Date.now()
        }));
        liberar();
      } catch (e) {
        err.textContent = e.message?.includes('Invalid') ? 'E-mail ou senha inválidos' : (e.message || 'Erro no login');
        err.classList.add('show');
        botao.disabled = false; botao.textContent = 'Entrar';
      }
    }
    botao.addEventListener('click', tentarLogin);
    [emailInp, senhaInp].forEach(i => i.addEventListener('keydown', e => { if (e.key === 'Enter') tentarLogin(); }));
    setTimeout(() => emailInp.focus(), 50);
  }

  function liberar() {
    const ov = document.getElementById('auth-gate-overlay');
    if (ov) ov.classList.add('hidden');
    construirLogoutBtn();
  }

  function construirLogoutBtn() {
    if (document.getElementById('auth-gate-logout')) return;
    injetarEstilos();
    const u = window.fogueteAuth?.user();
    const btn = document.createElement('button');
    btn.id = 'auth-gate-logout';
    btn.innerHTML = `👤 ${u?.email || 'usuário'} · sair`;
    btn.addEventListener('click', async () => {
      try { await window.fogueteSb.sb.auth.signOut(); } catch {}
      localStorage.removeItem(LS_USER_KEY);
      location.reload();
    });
    document.body.appendChild(btn);
  }

  function user() {
    try { return JSON.parse(localStorage.getItem(LS_USER_KEY) || 'null'); }
    catch { return null; }
  }

  window.fogueteAuth = { user, liberar, mostrar: construirOverlay };

  // No boot: espera o SDK, verifica sessão, mostra overlay se não logado
  document.addEventListener('DOMContentLoaded', () => {
    esperarSb(async (sb) => {
      construirOverlay();  // injeta mas pode ficar oculto se já logado
      try {
        const { data: { session } } = await sb.auth.getSession();
        if (session?.user && emailAutorizado(session.user.email)) {
          localStorage.setItem(LS_USER_KEY, JSON.stringify({
            email: session.user.email, id: session.user.id, at: Date.now()
          }));
          liberar();
        } else if (session?.user) {
          // Logado no Supabase mas não autorizado no Foguete — derruba a sessão
          await sb.auth.signOut();
          localStorage.removeItem(LS_USER_KEY);
        }
        // Reage a login/logout em outras abas
        sb.auth.onAuthStateChange((_evt, sess) => {
          if (sess?.user && emailAutorizado(sess.user.email)) {
            localStorage.setItem(LS_USER_KEY, JSON.stringify({ email: sess.user.email, id: sess.user.id, at: Date.now() }));
            liberar();
          } else {
            localStorage.removeItem(LS_USER_KEY);
            const ov = document.getElementById('auth-gate-overlay');
            if (ov) ov.classList.remove('hidden');
            const btn = document.getElementById('auth-gate-logout');
            if (btn) btn.remove();
          }
        });
      } catch (e) {
        console.error('[auth-gate] erro ao checar sessão:', e);
      }
    });
  });
})();
