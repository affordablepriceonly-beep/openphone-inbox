import { randomUUID } from 'node:crypto';
import { readFile, rename, unlink, writeFile } from 'node:fs/promises';
import type { IncomingMessage } from 'node:http';
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import { defineConfig, loadEnv, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

const API_VERSION = '2026-03-30';
const MAX_CONFIG_BODY_BYTES = 8192;
const LOCAL_ENV_PATH = fileURLToPath(new URL('./.env.local', import.meta.url));

function isValidApiKey(value: string): boolean {
  return /^[\x21-\x7E]{1,4096}$/.test(value);
}

function isMissingFile(error: unknown): boolean {
  return error instanceof Error
    && 'code' in error
    && error.code === 'ENOENT';
}

async function writeLocalEnv(contents: string): Promise<void> {
  const temporaryPath = `${LOCAL_ENV_PATH}.${randomUUID()}.tmp`;
  try {
    await writeFile(temporaryPath, contents, {
      encoding: 'utf8',
      flag: 'wx',
      mode: 0o600,
    });
    await rename(temporaryPath, LOCAL_ENV_PATH);
  } catch (error) {
    try {
      await unlink(temporaryPath);
    } catch (cleanupError) {
      if (!isMissingFile(cleanupError)) {
        console.error('Failed to clean up temporary Quo configuration file.', cleanupError);
      }
    }
    throw error;
  }
}

async function saveApiKey(apiKey: string): Promise<void> {
  let existing = '';
  try {
    existing = await readFile(LOCAL_ENV_PATH, 'utf8');
  } catch (error) {
    if (!isMissingFile(error)) throw error;
  }

  const retainedLines = existing
    .split(/\r?\n/)
    .filter((line) => !/^\s*(?:export\s+)?QUO_API_KEY\s*=/.test(line));
  const existingEntries = retainedLines.join('\n').replace(/\n+$/, '');
  const contents = `${existingEntries ? `${existingEntries}\n` : ''}`
    + `QUO_API_KEY=${JSON.stringify(apiKey)}\n`;
  await writeLocalEnv(contents);
}

async function removeApiKey(): Promise<void> {
  let existing: string;
  try {
    existing = await readFile(LOCAL_ENV_PATH, 'utf8');
  } catch (error) {
    if (isMissingFile(error)) return;
    throw error;
  }

  const lines = existing.split(/\r?\n/);
  const retainedLines = lines.filter(
    (line) => !/^\s*(?:export\s+)?QUO_API_KEY\s*=/.test(line),
  );
  if (retainedLines.length === lines.length) return;

  const remaining = retainedLines.join('\n').replace(/\n+$/, '');
  if (remaining) {
    await writeLocalEnv(`${remaining}\n`);
  } else {
    await unlink(LOCAL_ENV_PATH);
  }
}

function quoLocalProxy(initialApiKey: string, configurationError?: string): Plugin {
  return {
    name: 'quo-local-proxy',
    configureServer(server) {
      let apiKey = initialApiKey;
      const isTrustedLocalRequest = (request: IncomingMessage) => {
        const port = server.config.server.port ?? 3000;
        const host = request.headers.host;
        return Boolean(
          host
          && [`localhost:${port}`, `127.0.0.1:${port}`].includes(host)
          && request.headers.origin === `http://${host}`,
        );
      };

      server.middlewares.use((request, response, next) => {
        const path = request.url?.split('?')[0];

        if (path === '/api/status') {
          response.statusCode = 200;
          response.setHeader('Content-Type', 'application/json');
          response.setHeader('Cache-Control', 'no-store');
          response.end(JSON.stringify({
            configured: Boolean(apiKey),
            configurationError,
          }));
          return;
        }

        if (path === '/api/configure' && request.method === 'POST') {
          if (!isTrustedLocalRequest(request)) {
            response.statusCode = 403;
            response.end();
            return;
          }

          if (!request.headers['content-type']?.startsWith('application/json')) {
            response.statusCode = 415;
            response.end();
            return;
          }

          let bytesReceived = 0;
          let bodyTooLarge = false;
          const chunks: Buffer[] = [];
          const contentLength = Number(request.headers['content-length']);
          if (Number.isFinite(contentLength) && contentLength > MAX_CONFIG_BODY_BYTES) {
            response.statusCode = 413;
            response.end();
            return;
          }

          request.on('data', (chunk: Buffer) => {
            if (bodyTooLarge) return;
            bytesReceived += chunk.length;
            if (bytesReceived > MAX_CONFIG_BODY_BYTES) {
              bodyTooLarge = true;
              response.statusCode = 413;
              response.end();
              return;
            }
            chunks.push(chunk);
          });

          request.on('end', () => {
            if (bodyTooLarge) return;

            let payload: unknown;
            try {
              payload = JSON.parse(Buffer.concat(chunks).toString('utf8'));
            } catch {
              response.statusCode = 400;
              response.end(JSON.stringify({ message: 'Request body must be valid JSON.' }));
              return;
            }

            const candidate = payload !== null
              && typeof payload === 'object'
              && !Array.isArray(payload)
              && 'apiKey' in payload
              ? payload.apiKey
              : undefined;
            if (
              typeof candidate !== 'string'
              || !candidate.trim()
              || candidate.length > 4096
              || !isValidApiKey(candidate.trim())
            ) {
              response.statusCode = 400;
              response.setHeader('Content-Type', 'application/json');
              response.end(JSON.stringify({
                message: 'Enter a Quo API key using printable ASCII characters only.',
              }));
              return;
            }

            void saveApiKey(candidate.trim()).then(() => {
              response.statusCode = 200;
              response.setHeader('Content-Type', 'application/json');
              response.setHeader('Cache-Control', 'no-store');
              response.end(JSON.stringify({ message: 'Key saved. Restarting the local server.' }));
              setTimeout(() => {
                void server.restart().catch((error: unknown) => {
                  console.error('Failed to restart the local server after saving the Quo key.', error);
                });
              }, 250);
            }).catch((error: unknown) => {
              console.error('Failed to save the local Quo API key.', error);
              if (!response.headersSent) {
                response.statusCode = 500;
                response.setHeader('Content-Type', 'application/json');
                response.end(JSON.stringify({
                  message: 'Could not save the key locally. Check the dev server output and try again.',
                }));
              }
            });
          });
          return;
        }

        if (path === '/api/signout' && request.method === 'POST') {
          if (!isTrustedLocalRequest(request)) {
            response.statusCode = 403;
            response.end();
            return;
          }

          void removeApiKey().then(() => {
            delete process.env.QUO_API_KEY;
            apiKey = '';
            response.statusCode = 200;
            response.setHeader('Content-Type', 'application/json');
            response.setHeader('Cache-Control', 'no-store');
            response.end(JSON.stringify({ message: 'Signed out. Restarting the local server.' }));
            setTimeout(() => {
              void server.restart().catch((error: unknown) => {
                console.error('Failed to restart the local server after signing out.', error);
              });
            }, 250);
          }).catch((error: unknown) => {
            console.error('Failed to remove the local Quo API key.', error);
            if (!response.headersSent) {
              response.statusCode = 500;
              response.setHeader('Content-Type', 'application/json');
              response.end(JSON.stringify({
                message: 'Could not remove the key locally. Check the dev server output and try again.',
              }));
            }
          });
          return;
        }

        if (path?.startsWith('/api/') && !apiKey) {
          response.statusCode = 503;
          response.setHeader('Content-Type', 'application/json');
          response.end(JSON.stringify({
            message: configurationError
              ?? 'Set QUO_API_KEY in .env.local and restart the local dev server.',
          }));
          return;
        }

        next();
      });
    },
  };
}

export default defineConfig(({ mode }) => {
  const localEnv = loadEnv(mode, '.', 'QUO_API_KEY');
  const savedApiKey = (localEnv.QUO_API_KEY || '').trim();
  const apiKey = isValidApiKey(savedApiKey) ? savedApiKey : '';
  const configurationError = savedApiKey && !apiKey
    ? 'The saved API key contains unsupported characters. Re-enter it to reconnect.'
    : undefined;

  return {
    plugins: [
      quoLocalProxy(apiKey, configurationError),
      react(),
    ],
    server: {
      host: '127.0.0.1',
      port: 3000,
      proxy: {
        '/api': {
          target: 'https://api.quo.com',
          changeOrigin: true,
          rewrite: (path) => path.replace(/^\/api/, ''),
          headers: {
            Authorization: apiKey,
            'Quo-Api-Version': API_VERSION,
          },
        },
      },
    },
    build: {
      sourcemap: true,
      rollupOptions: {
        output: {
          manualChunks: {
            vendor: ['react', 'react-dom'],
            query: ['@tanstack/react-query'],
            virtual: ['@tanstack/react-virtual'],
            date: ['date-fns'],
          },
        },
      },
    },
  };
});
