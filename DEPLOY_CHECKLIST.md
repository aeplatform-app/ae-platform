# UAOS Music — Deployment Checklist R122
Generated: 2026-12-20

## Pre-launch gates (owner must confirm each)
- [ ] G1: Owner reviews PR #4 content and approves merge to `agent/web-final`
- [ ] G2: Owner connects `agent/web-final` branch as the Cloudflare Pages production branch
- [ ] G3: Owner verifies aeplatform.app resolves to Cloudflare Pages (DNS already points to CF: 104.21.55.181 / 172.67.172.27 ✓)
- [ ] G4: Owner confirms no open payment/checkout links before making production live

## Deployment steps (after all gates green)
1. Merge PR #4 (`agent/web-dev-20261220` → `agent/web-final`) on GitHub
2. In Cloudflare Pages dashboard: set Production branch = `agent/web-final`
3. Trigger deploy or push any change to `agent/web-final` to start CF Pages build
4. Verify https://aeplatform.app returns HTTP 200 (site currently returns 404 — CF Pages not yet connected to this branch)
5. Test key pages: /, /pricing/, /products/uaos-music/, /status/, /support/, /ar/, /de/

## Rollback
- Revert Cloudflare Pages production branch back to `main` (coming-soon page)
- No data loss risk — purely static files

## Vercel note
- All preview deployments on Vercel are failing (missing `vercel.json` with correct `outputDirectory`)
- R122 adds `vercel.json` with `outputDirectory: "."` — this fixes preview deploys
- Production (main branch) on Vercel still works (uses `outputDirectory: "public"`)
- If Cloudflare Pages is the deployment target (confirmed by DNS), Vercel previews are optional

## DNS status (checked 2026-12-20)
- aeplatform.app A: 104.21.55.181, 172.67.172.27 (Cloudflare)
- www.aeplatform.app: same IPs
- DNS is correct. The 404 is because CF Pages production branch = main (coming-soon), not agent/web-final.
- No DNS changes needed.

## Remaining owner-only items
- Connect Cloudflare Pages to `agent/web-final` branch (dashboard action, no agent can do this)
- Paddle checkout integration (when ready to open sales)
- Video assets for demo sections (optional — sections degrade gracefully without them)
