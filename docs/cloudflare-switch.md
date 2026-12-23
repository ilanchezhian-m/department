# Switching Back to Cloudflare Workers (Future Reference)

This project is currently configured to deploy cleanly on **Vercel** using standard `next build` and Node.js `process.env`.
The dormant Cloudflare config files ([wrangler.jsonc](../wrangler.jsonc) and [open-next.config.ts](../open-next.config.ts)) remain in the repo.

## Exact Changes Needed to Switch to Cloudflare Workers

1. **[next.config.ts](../next.config.ts)**
   - Import `initOpenNextCloudflareForDev` from `@opennextjs/cloudflare` and call `initOpenNextCloudflareForDev();` at the bottom of the file.

2. **[src/lib/env.ts](../src/lib/env.ts)**
   - Import `getCloudflareContext` from `@opennextjs/cloudflare` and read `DATABASE_URL` and `AUTH_SECRET` from `(await getCloudflareContext({ async: true })).env` with `process.env` fallback.

3. **Secrets & Local Env**
   - Put `DATABASE_URL` and `AUTH_SECRET` in `.dev.vars` locally (gitignored).
   - Upload live secrets with:
     - `npx wrangler secret put DATABASE_URL`
     - `npx wrangler secret put AUTH_SECRET`

4. **Deploy & Check Free-Plan 10 ms CPU Limit**
   - Run `npm run cf:deploy` and monitor `npx wrangler tail` while signing in (`scrypt` `N=16384, r=8, p=1`) and saving a bill.
   - Do **not** weaken `scrypt` parameters to fit the 10 ms Free plan limit; if Error `1102` (CPU time exceeded) occurs, upgrade to the Cloudflare Workers Paid plan (\$5/mo) or stay on Vercel.
