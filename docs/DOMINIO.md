# Bringing pokesurvivor.com online

The domain was bought on **Cloudflare** and does not point anywhere yet.
Everything in the code is already prepared: only the steps marked **YOU**
remain (the ones that need your account) and the final step, which I do when you tell me.

Status as of 10-10-2026:

- [x] Domain bought on Cloudflare (Cloudflare DNS servers active).
- [x] `pokesurvivor.com` and `www.pokesurvivor.com` added in Firebase → authorized
      domains (Google sign-in will work from day one).
- [x] Pages, sitemap, robots, 404, and share image,
      generated and tested (Lighthouse: SEO 100, accessibility 100).
- [x] Final-step script rehearsed: `tools/activar_dominio.sh`.
- [x] Step 1 · DNS on Cloudflare (**YOU**)
- [x] Step 2 · Verify the domain on GitHub (**YOU**, recommended)
- [x] Step 3 · Final step (**ME**): done on 10-10-2026, with HTTPS
- [ ] Step 4 · Google Search Console and Bing (**YOU**)

---

## Step 1 · DNS on Cloudflare (YOU, 5 minutes)

1. Go to <https://dash.cloudflare.com> → choose **pokesurvivor.com** →
   left menu **DNS → Records**.
2. Click **Add record** and create these 9 records. On all of them, the
   **Proxy status** switch must stay on **DNS only** (**grey** cloud, not orange).

   | Type  | Name  | IPv4 / IPv6 / Target  |
   | ----- | ----- | --------------------- |
   | A     | `@`   | `185.199.108.153`     |
   | A     | `@`   | `185.199.109.153`     |
   | A     | `@`   | `185.199.110.153`     |
   | A     | `@`   | `185.199.111.153`     |
   | AAAA  | `@`   | `2606:50c0:8000::153` |
   | AAAA  | `@`   | `2606:50c0:8001::153` |
   | AAAA  | `@`   | `2606:50c0:8002::153` |
   | AAAA  | `@`   | `2606:50c0:8003::153` |
   | CNAME | `www` | `jpter78.github.io`   |

   Those are the GitHub Pages addresses, which is where the game is hosted.

> **Why the grey cloud:** with the orange cloud, Cloudflare sits in the middle and
> GitHub cannot create the HTTPS certificate (the padlock). Also, with Cloudflare's
> "Flexible" SSL mode the site enters a redirect loop. In grey everything
> works the first time; later you can turn the orange cloud on with SSL
> **Full (strict)** if it ever matters, but it is not needed.

Optional and free in the same panel:

- **DNSSEC** (DNS menu → Settings → Enable DNSSEC): protects the domain against
  spoofing.
- **Email Routing**: a `contacto@pokesurvivor.com` address that arrives in your Gmail,
  if you want an email with the game's name.

When it is done, tell me **"DNS is up"** and I will check that it resolves from outside
(it usually takes from 5 minutes to 1 hour).

## Step 2 · Verify the domain on GitHub (YOU, recommended, 3 minutes)

This protects the domain: it stops another GitHub account from using pokesurvivor.com.

1. Go to <https://github.com/settings/pages> (with the JPTER78 account).
2. **Add a domain** → type `pokesurvivor.com` → **Add domain**.
3. GitHub shows you a **TXT** record: a name like
   `_github-pages-challenge-JPTER78` and a long value.
4. In Cloudflare → DNS → Records → **Add record**: Type **TXT**, Name the one GitHub gave you
   (without `.pokesurvivor.com` at the end), Content the long value.
5. Go back to GitHub and click **Verify**. If it says no, wait a few minutes and try again.

## Step 3 · Final step (ME)

Once DNS works, I do all of this:

1. `bash tools/activar_dominio.sh`: builds the game with SEO, regenerates the
   pages, creates the `CNAME` file, and prepares the commit (it checks that no
   private data slips in).
2. I upload it to GitHub and set the GitHub Pages domain to `pokesurvivor.com`.
3. I wait for GitHub to create the certificate and turn on **Enforce HTTPS**.
4. I check in a real browser: the site, `www.` → without `www`, the old
   github.io address → the new one, the old `/en/` and Spanish URLs redirecting, signing in with an account and with Google,
   the ranking, and co-op.
5. I set `https://pokesurvivor.com` as the website of the GitHub repository.

**Watch out for guest saves:** they are stored in the browser and tied to the
address. Anyone who plays as a guest on `jpter78.github.io` will not see that save on
`pokesurvivor.com` (registered accounts will, because they are in the cloud). If someone
asks you: create an account before the switch.

## Step 4 · Google Search Console and Bing (YOU, after step 3)

1. <https://search.google.com/search-console> → **Add property** →
   **Domain** → `pokesurvivor.com`.
2. Because the domain is on Cloudflare, Google offers to **verify with Cloudflare**
   automatically: accept it and you are done (otherwise it gives you a TXT to add as in
   step 2).
3. **Sitemaps** menu → type `sitemap.xml` → **Submit**.
4. **URL inspection** menu → `https://pokesurvivor.com/` → **Request
   indexing**. Repeat with `https://pokesurvivor.com/guide/`
   and `https://pokesurvivor.com/pokedex/`.
5. Bing (and with it DuckDuckGo and Ecosia): <https://www.bing.com/webmasters> →
   **Import from Google Search Console**.

Google takes from a few days to a couple of weeks to start showing the site.

## Afterwards

- Change the link in the YouTube trailer description, on Ko-fi, and wherever you
  have shared it.
- What helps ranking the most from here on is in [SEO.md](SEO.md),
  section 3 (links from YouTube, itch.io, Reddit, Discord...).
