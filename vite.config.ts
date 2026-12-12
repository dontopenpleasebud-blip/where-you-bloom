import react from '@vitejs/plugin-react';
import { execSync } from 'node:child_process';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { defineConfig, type Plugin } from 'vite';

function resolveBuildCommit(): string {
  if (process.env.VERCEL_GIT_COMMIT_SHA) {
    return process.env.VERCEL_GIT_COMMIT_SHA.slice(0, 7);
  }
  try {
    return execSync('git rev-parse --short HEAD', { stdio: ['ignore', 'pipe', 'ignore'] })
      .toString()
      .trim() || 'local';
  } catch {
    return 'local';
  }
}

const BLOCKED_SEGMENTS = [
  '/.local-assets',
  '/artifacts/private',
  '/.git',
];

function isBlockedPrivatePath(rawUrl: string | undefined): boolean {
  if (!rawUrl) return false;
  const withoutQuery = rawUrl.split('?')[0] ?? '';
  let decoded: string;
  try {
    decoded = decodeURIComponent(withoutQuery);
  } catch {
    return true;
  }

  const normalized = decoded.replace(/\\/g, '/').replace(/\/+/g, '/').toLowerCase();

  for (const segment of BLOCKED_SEGMENTS) {
    if (normalized === segment || normalized.includes(`${segment}/`) || normalized.endsWith(segment)) {
      return true;
    }
  }

  // Block .env and .env.* except .env.example
  const lastSlash = normalized.lastIndexOf('/');
  const filename = lastSlash >= 0 ? normalized.slice(lastSlash + 1) : normalized;
  if ((filename === '.env' || filename.startsWith('.env.')) && filename !== '.env.example') {
    return true;
  }

  return false;
}

function blockPrivateAssetsMiddleware(
  req: IncomingMessage,
  res: ServerResponse,
  next: () => void,
): void {
  if (isBlockedPrivatePath(req.url)) {
    res.statusCode = 403;
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.end('403 Forbidden: Private local asset access is denied.');
    return;
  }
  next();
}

function privateAssetGuardPlugin(): Plugin {
  return {
    name: 'where-you-bloom-private-asset-guard',
    enforce: 'pre',
    configureServer(server) {
      server.middlewares.use(blockPrivateAssetsMiddleware);
    },
    configurePreviewServer(server) {
      server.middlewares.use(blockPrivateAssetsMiddleware);
    },
  };
}

// External tunnel hosts are disabled by default so private local photos stay localhost-only.
// Opt in with VITE_ALLOW_TUNNEL=true only for safe synthetic/non-private mobile testing.
const allowTunnelHosts = process.env.VITE_ALLOW_TUNNEL === 'true';
const showViteDevtools = process.env.VITE_SHOW_DEVTOOLS === 'true';

// https://vite.dev/config/
export default defineConfig({
  define: {
    __BUILD_COMMIT__: JSON.stringify(resolveBuildCommit()),
    __BUILD_TIME__: JSON.stringify(new Date().toISOString()),
  },
  // Hide Vite DevTools floating badge in clean recipient previews without bypassing auth checks.
  devtools: showViteDevtools ? { apply: 'serve' } : false,
  plugins: [react(), privateAssetGuardPlugin()],
  server: {
    host: allowTunnelHosts ? true : 'localhost',
    allowedHosts: allowTunnelHosts
      ? ['.serveo.net', '.serveousercontent.com']
      : [],
    fs: {
      strict: true,
      deny: [
        '.local-assets',
        '**/.local-assets/**',
        'artifacts/private',
        '**/artifacts/private/**',
        '.env',
        '.env.*',
        '.git',
        '**/.git/**',
      ],
    },
  },
});
