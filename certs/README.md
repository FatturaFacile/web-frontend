# Local HTTPS certificate

`pnpm start` serves the app over HTTPS with the ASP.NET Core development certificate, the same one the .NET API
uses, so browser and dev proxy trust both. mkcert is not used.

## One-time setup (macOS, Windows, Linux)

```bash
dotnet dev-certs https --trust
```

Restart the browser afterwards, then open `https://localhost:4200`.

## What happens on `pnpm start`

`scripts/ng-env.mjs` calls `scripts/dev-cert.mjs`, which runs the following when `certs/localhost.pem` is missing and
passes the files to `ng serve` through `--ssl-cert` / `--ssl-key`:

```bash
dotnet dev-certs https --export-path certs/localhost.pem --format Pem --no-password
```

This writes `certs/localhost.pem` (certificate) and `certs/localhost.key` (private key). Both are git-ignored. Delete
them to re-export, for example after `dotnet dev-certs https --clean`.

The dev server runs Node with `--use-system-ca` (Node 22.15 or newer), so the dev proxy verifies the API certificate
against the system store where `--trust` installed it. No TLS verification is disabled.
