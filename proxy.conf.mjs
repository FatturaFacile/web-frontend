// Dev-server proxy: /api and /sanctum are forwarded to API_PROXY_TARGET, so the app stays same-origin and
// Sanctum cookie authentication works on localhost. scripts/ng-env.mjs sets API_PROXY_TARGET from
// env/<configuration>.env, .env or the shell (see README "Environment configuration").
const target = process.env.API_PROXY_TARGET;

if (!target) {
  throw new Error(
    'API_PROXY_TARGET is not set: start the dev server with `pnpm start` or `pnpm run start:local`.',
  );
}

// API_PROXY_INSECURE=true (env/local.env) disables TLS verification, e.g. for the untrusted ASP.NET Core dev certificate.
const secure = process.env.API_PROXY_INSECURE !== 'true';

const route = {
  target,
  secure,
  changeOrigin: true,
  cookieDomainRewrite: '',
  cookiePathRewrite: '/',
  headers: {
    'X-Forwarded-Host': 'localhost:4200',
    'X-Forwarded-Proto': 'https',
  },
  on: {
    proxyRes(proxyRes) {
      // HTTP/2 (RFC 7540 8.1.2.4) has no status reason phrase; clearing it avoids Node's UnsupportedWarning.
      delete proxyRes.statusMessage;
    },
  },
};

export default {
  '/api': route,
  '/sanctum': { ...route },
};
