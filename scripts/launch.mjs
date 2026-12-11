import { spawn } from 'node:child_process';
import http from 'node:http';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const mode = (process.argv[2] ?? 'dev').toLowerCase();
const requestedPort = process.argv[3] ? Number(process.argv[3]) : null;
const PORTS = requestedPort
  ? [requestedPort]
  : Array.from({ length: 20 }, (_, index) => 3210 + index);
const MARKER = 'PhotoCalendar Studio';
const OPEN_BROWSER = process.env.PCS_NO_OPEN !== '1';

function readRoot(port) {
  return new Promise((resolve) => {
    const request = http.get({ host: '127.0.0.1', port, path: '/', timeout: 1000 }, (response) => {
      let body = '';
      response.setEncoding('utf8');
      response.on('data', (chunk) => {
        if (body.length < 200_000) body += chunk;
      });
      response.on('end', () => resolve({ status: response.statusCode ?? 0, body }));
    });
    request.on('error', () => resolve(null));
    request.on('timeout', () => {
      request.destroy();
      resolve(null);
    });
  });
}

async function isOurApp(port) {
  const result = await readRoot(port);
  return result?.status === 200 && result.body.includes(MARKER);
}

function isPortFree(port) {
  return new Promise((resolve) => {
    const server = net.createServer();
    server.once('error', () => resolve(false));
    server.once('listening', () => {
      server.close(() => resolve(true));
    });
    server.listen(port, '127.0.0.1');
  });
}

function openBrowser(url) {
  if (!OPEN_BROWSER) return;
  const child = spawn('cmd', ['/c', 'start', '', url], {
    detached: true,
    stdio: 'ignore',
  });
  child.unref();
}

function run(command, args) {
  return spawn(command, args, {
    cwd: root,
    stdio: 'inherit',
    shell: true,
  });
}

function waitForExit(child) {
  return new Promise((resolve) => child.once('exit', (code) => resolve(code ?? 0)));
}

async function waitForApp(port, child) {
  let exited = null;
  child.once('exit', (code) => {
    exited = code ?? 1;
  });
  const started = Date.now();
  while (Date.now() - started < 120_000) {
    if (exited !== null) return false;
    if (await isOurApp(port)) return true;
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  return false;
}

async function choosePort() {
  for (const port of PORTS) {
    if (await isPortFree(port)) return port;
  }
  return null;
}

async function findRunningApp() {
  const ports = requestedPort ? PORTS : [...PORTS, 3000];
  for (const port of ports) {
    if (await isOurApp(port)) return port;
  }
  return null;
}

async function startDev(port) {
  console.log(`[start] Starting dev server: http://localhost:${port}/`);
  const child = run('npm', ['run', 'dev', '--', '-p', String(port)]);
  const ready = await waitForApp(port, child);
  if (!ready) {
    if (child.exitCode === null) child.kill();
    console.error(`[start] Dev server did not start on http://localhost:${port}/`);
    process.exit(1);
  }
  const url = `http://localhost:${port}/`;
  console.log(`[start] PhotoCalendar Studio: ${url}`);
  openBrowser(url);
  const code = await waitForExit(child);
  process.exit(code);
}

async function startPreview(port) {
  console.log('[start] Building static export...');
  const build = run('npm', ['run', 'build']);
  const buildCode = await waitForExit(build);
  if (buildCode !== 0) process.exit(buildCode);
  console.log(`[start] Starting preview: http://localhost:${port}/`);
  const child = run('npm', ['start', '--', '-l', String(port)]);
  const ready = await waitForApp(port, child);
  if (!ready) {
    if (child.exitCode === null) child.kill();
    console.error(`[start] Preview did not start on http://localhost:${port}/`);
    process.exit(1);
  }
  const url = `http://localhost:${port}/`;
  console.log(`[start] PhotoCalendar Studio: ${url}`);
  openBrowser(url);
  const code = await waitForExit(child);
  process.exit(code);
}

async function runScript(name) {
  const child = run('npm', ['run', name]);
  process.exit(await waitForExit(child));
}

async function main() {
  if (mode === 'help') {
    console.log(`Usage: start.bat [dev|build|preview|test|verify] [port]

  dev      start the dev server (default, port 3210 by default)
  build    create the static export in .\\out
  preview  build and serve the static export
  test     run unit tests
  verify   lint + typecheck + test + build`);
    return;
  }
  if (mode === 'build' || mode === 'test' || mode === 'verify') {
    await runScript(mode);
    return;
  }
  if (mode !== 'dev' && mode !== 'preview') {
    console.error(`[start] Unknown mode: ${mode}`);
    process.exit(1);
  }
  const running = await findRunningApp();
  if (running !== null) {
    const url = `http://localhost:${running}/`;
    console.log(`[start] PhotoCalendar Studio is already running: ${url}`);
    openBrowser(url);
    return;
  }
  const port = await choosePort();
  if (port === null) {
    console.error('[start] No free port found.');
    process.exit(1);
  }
  if (mode === 'preview') await startPreview(port);
  else await startDev(port);
}

main().catch((error) => {
  console.error('[start]', error);
  process.exit(1);
});
