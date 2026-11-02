#!/usr/bin/env bash
# Final step for the pokesurvivor.com domain (see docs/DOMINIO.md).
#   DRY=1 bash tools/activar_dominio.sh   dry run: prepares everything, shows what would be uploaded, and leaves the tree as it was
#   bash tools/activar_dominio.sh         prepares and makes the commit (the push and GitHub Pages are separate)
set -euo pipefail
cd "$(dirname "$0")/.."
DOMAIN=pokesurvivor.com

# 1. The game with the SEO blocks, the data, and the pages.
node tools/build.js
node tools/export_data.js
python tools/make_seo_pages.py

# 2. Custom domain for GitHub Pages.
echo "$DOMAIN" > CNAME

FILES=(CNAME .gitignore index.html js/app.min.js 404.html robots.txt sitemap.xml assets/og-image.jpg
       achievements contact guide items legendaries moves news pokedex shinies support types
       apoyar contacto en guia legendarios logros movimientos novedades objetos tipos
       docs/SEO.md docs/DOMINIO.md tools/export_data.js tools/make_seo_pages.py tools/activar_dominio.sh)
git add "${FILES[@]}"
echo "--- would upload:"
git diff --cached --stat | tail -5
git diff --cached --name-only | grep -c . | xargs echo "files:"

undo() { git reset -q; rm -f CNAME; node tools/build.js --no-seo; }

# Never private data (this script does not count: it contains the words being searched for).
if git diff --cached -- . ':(exclude)tools/activar_dominio.sh' | grep -qiE "jonathanclase78|assesingamerxd|CONTACTOS_CREADORES"; then
  echo "ERROR: there is private data in what is about to be uploaded"; undo; exit 1
fi

if [ "${DRY:-0}" = "1" ]; then
  undo
  echo "--- dry run finished: everything is as it was"
  exit 0
fi

git commit -q -m "Custom domain $DOMAIN: pages, sitemap and CNAME"
echo "--- commit done. Still to do: git push and, in GitHub Pages, the domain and HTTPS."
