// Makes sure the ASP.NET Core development certificate is exported for `ng serve`.
//
// The dev server must present the same certificate that `dotnet dev-certs https --trust` installs, so the
// browser trusts it and the API (same certificate) is trusted by Node too (see --use-system-ca in ng-env.mjs).
// The export (certs/localhost.pem + certs/localhost.key, git-ignored) is created only when missing.
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';

/**
 * Exports the dotnet dev certificate as PEM (certificate + private key) when it is not exported yet.
 * @param {string} root repository root
 * @returns {{ sslCert: string, sslKey: string }} paths relative to the repository root
 */
export function ensureDevCert(root) {
  const sslCert = 'certs/localhost.pem';
  const sslKey = 'certs/localhost.key';
  if (existsSync(join(root, sslCert)) && existsSync(join(root, sslKey))) {
    return { sslCert, sslKey };
  }
  mkdirSync(join(root, 'certs'), { recursive: true });
  const result = spawnSync(
    'dotnet',
    ['dev-certs', 'https', '--export-path', sslCert, '--format', 'Pem', '--no-password'],
    { cwd: root, stdio: 'inherit' },
  );
  if (result.error || result.status !== 0 || !existsSync(join(root, sslKey))) {
    throw new Error(
      'Could not export the ASP.NET Core dev certificate. Install the .NET SDK, then run ' +
        '`dotnet dev-certs https --trust` once (see certs/README.md).',
    );
  }
  return { sslCert, sslKey };
}
