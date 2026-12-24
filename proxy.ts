import { rewrite, next } from '@vercel/functions';

const HOSTS_FOGUETE = new Set([
  'foguete.ubusiness.com.br',
  'foguete.ubcotacoes.com.br',
]);
const HOSTS_LANDING = new Set([
  'ubusiness.com.br',
  'www.ubusiness.com.br',
]);

export default function proxy(request: Request) {
  const url = new URL(request.url);
  const host = url.hostname.toLowerCase();
  const path = url.pathname;

  if (path.startsWith('/api/') || path.startsWith('/proposta-api/')) {
    return next();
  }

  if (HOSTS_FOGUETE.has(host) && !path.startsWith('/foguete/')) {
    const dest = new URL(request.url);
    dest.pathname = path === '/' ? '/foguete/index.html' : '/foguete' + path;
    return rewrite(dest);
  }

  if (HOSTS_LANDING.has(host) && !path.startsWith('/landing/')) {
    const dest = new URL(request.url);
    dest.pathname = path === '/' ? '/landing/index.html' : '/landing' + path;
    return rewrite(dest);
  }

  return next();
}
