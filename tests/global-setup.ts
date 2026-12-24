import { execFileSync } from 'node:child_process';
import { setTimeout as sleep } from 'node:timers/promises';
import pg from 'pg';
import type { TestProject } from 'vitest/node';

declare module 'vitest' {
  interface ProvidedContext {
    postgresUrl: string;
  }
}

const docker = (...args: string[]) => execFileSync('docker', args, { encoding: 'utf8' }).trim();

/** Блокировки проверяются только на настоящем PostgreSQL: на время тестов он поднимается в Docker. */
export default async function setup(project: TestProject) {
  const container = docker(
    'run',
    '--rm',
    '--detach',
    '--publish=127.0.0.1::5432',
    '--env=POSTGRES_HOST_AUTH_METHOD=trust',
    'postgres:18-alpine',
  );
  const port = docker('port', container, '5432/tcp').split(':').pop();
  const url = `postgres://postgres@127.0.0.1:${port}`;

  const stop = () => void docker('rm', '--force', '--volumes', container);

  try {
    await waitUntilReady(url);
  } catch (error) {
    stop();
    throw error;
  }
  project.provide('postgresUrl', url);
  return stop;
}

async function waitUntilReady(url: string) {
  for (let attempt = 1; ; attempt++) {
    const client = new pg.Client({ connectionString: `${url}/postgres` });
    client.on('error', () => {});
    try {
      await client.connect();
      return await client.end();
    } catch (error) {
      if (attempt === 100) throw error;
      await sleep(200);
    }
  }
}
