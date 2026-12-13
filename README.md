# Coperbyte Technologies — Cloud ERP Web Application

Production-ready, zero-build static web application pre-configured for **GitHub → Cloudflare Pages** deployment, branded for **Coperbyte Technologies** with the official Coperbyte Technologies logo.

## Repository Structure

| File / Folder | Purpose |
| :--- | :--- |
| `index.html` | Complete Coperbyte Technologies ERP frontend (21+ modules, embedded logo, dual Supabase PostgreSQL / Apps Script support). |
| `logo.png`, `logo.svg`, `favicon.png` | Official Coperbyte Technologies brand logo & favicon assets. |
| `manifest.json` | Progressive Web App (PWA) manifest for installing on mobile/desktop. |
| `_redirects` | Cloudflare Pages SPA fallback (`/* /index.html 200`) so direct routes (`/cashier`, `/admin`, `/track`) never 404. |
| `_headers` | Cloudflare Pages security & caching headers (`X-Frame-Options`, `nosniff`, camera permissions for photo capture). |
| `wrangler.toml` | Optional Cloudflare Wrangler CLI deployment config. |
| `supabase/` & `migration/` | Full 45-table Supabase PostgreSQL schema, seed data, Edge Function API, and data importer. |

---

## Deploy via GitHub → Cloudflare Pages (5 Minutes)

### Step 1: Push This Folder to GitHub
1. Create a new repository on [github.com](https://github.com/new) (e.g., `coperbyte-erp`).
2. Extract this ZIP and run inside the folder (or upload all files via GitHub web UI):
   ```bash
   git init
   git add .
   git commit -m "Deploy Coperbyte Technologies ERP for Cloudflare Pages"
   git branch -M main
   git remote add origin https://github.com/YOUR_GITHUB_USERNAME/coperbyte-erp.git
   git push -u origin main
   ```

### Step 2: Connect GitHub to Cloudflare Pages
1. Log in to [dash.cloudflare.com](https://dash.cloudflare.com).
2. In the left sidebar, go to **Workers & Pages** → **Create** → **Pages** → **Connect to Git**.
3. Authorize GitHub and select your **`coperbyte-erp`** repository.
4. Set the **Build Settings** exactly as follows:
   - **Project name:** `coperbyte-erp`
   - **Production branch:** `main`
   - **Framework preset:** `None`
   - **Build command:** *(leave completely blank)*
   - **Build output directory:** `/` *(or `.`)*
5. Click **Save and Deploy**.

Within ~30 seconds, Cloudflare will publish your app live at `https://coperbyte-erp.pages.dev` with automatic global SSL and instant redeploys whenever you push to `main`.

### Step 3: Connect Your Custom Company Domain (Optional)
1. In your Cloudflare Pages project, click **Custom domains** → **Set up a custom domain**.
2. Enter your domain (e.g., `portal.coperbytetechnologies.com` or `app.clientbakery.com`).
3. Cloudflare automatically issues a free SSL certificate and routes traffic globally.

### Step 4: Switch Backend to Supabase PostgreSQL (Optional)
Open `index.html` and update `APP_CONFIG`:
```js
const APP_CONFIG = {
  BACKEND_MODE: 'supabase',
  SUPABASE_EDGE_URL: 'https://YOUR_PROJECT_REF.supabase.co/functions/v1/api',
  SUPABASE_ANON_KEY: 'YOUR_SUPABASE_ANON_KEY',
  TENANT_ID: 'default',
  API_SECRET: '2026fcv1204',
};
```
Commit and push to GitHub — Cloudflare Pages automatically redeploys your update in seconds.

---
**Developed by Coperbyte Technologies**  
No. 4 Ayeteju, Baba Adisa Road, Ibeju-Lekki, Lagos • Tel/WhatsApp: 08062852371
