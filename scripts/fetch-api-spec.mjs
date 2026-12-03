// Downloads the OpenAPI export of web-api (generated, no longer committed there) to .api/openapi.json.
// Source: the assets of the rolling `api-docs` release, refreshed by web-api on every push to dev.
//
// Usage: node scripts/fetch-api-spec.mjs [--force]
//   API_SPEC_URL   override the download URL (e.g. the asset of another release)
//   API_SPEC_FILE  use this local file instead of downloading (e.g. an export made with `php artisan docs:export`)
// The file is re-downloaded when it is missing or older than 12 hours (or with --force).
import { copyFileSync, existsSync, mkdirSync, statSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';

const target = '.api/openapi.json';
const url = process.env.API_SPEC_URL ?? 'https://github.com/FatturaFacile/web-api/releases/download/api-docs/openapi.json';
const maxAgeMs = 12 * 60 * 60 * 1000;

mkdirSync(dirname(target), { recursive: true });

if (process.env.API_SPEC_FILE) {
  copyFileSync(process.env.API_SPEC_FILE, target);
  console.log(`Copied ${process.env.API_SPEC_FILE} to ${target}`);
  process.exit(0);
}

if (!process.argv.includes('--force') && existsSync(target) && Date.now() - statSync(target).mtimeMs < maxAgeMs) {
  process.exit(0);
}

const response = await fetch(url);
if (!response.ok) {
  console.error(`Cannot download ${url}: HTTP ${response.status}. Set API_SPEC_FILE to a local export (php artisan docs:export in web-api).`);
  process.exit(1);
}
const body = Buffer.from(await response.arrayBuffer());
JSON.parse(body.toString('utf8')); // fail early on a truncated or non-JSON download
writeFileSync(target, body);
console.log(`Downloaded ${url} (${(body.length / 1048576).toFixed(1)} MB) to ${target}`);
