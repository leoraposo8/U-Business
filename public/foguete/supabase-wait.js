// Script síncrono — define um helper de espera ANTES do módulo supabase-client
// carregar (porque <script type="module"> é async e Alpine init() roda em paralelo).
window.esperarFogueteSb = function(timeoutMs = 5000) {
  return new Promise((resolve, reject) => {
    const t0 = Date.now();
    const check = () => {
      if (window.fogueteSb) resolve(window.fogueteSb);
      else if (Date.now() - t0 > timeoutMs) reject(new Error('timeout supabase-client'));
      else setTimeout(check, 30);
    };
    check();
  });
};
