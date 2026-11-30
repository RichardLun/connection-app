# Vendored libraries

The app loads these two libraries from this folder instead of a CDN, so a slow
or broken CDN (or a surprise new version) can't stop leaders or kids from using
it. Both are MIT licensed. Richard looks after this folder.

| File | Package | Version |
|---|---|---|
| `supabase-js.mjs` | `@supabase/supabase-js` (exports `createClient`) | 2.119.2 |
| `qrcode-generator.mjs` | `qrcode-generator` (default export) | 1.4.4 |

To update one, build it in a scratch folder (not in this repo):

```
npm init -y
npm i @supabase/supabase-js@VERSION qrcode-generator@1.4.4 esbuild
echo 'export { createClient } from "@supabase/supabase-js";' > supa-entry.js
echo 'import qrcode from "qrcode-generator"; export default qrcode;' > qr-entry.js
npx esbuild supa-entry.js --bundle --format=esm --platform=browser --target=es2020 --minify --legal-comments=eof --outfile=supabase-js.mjs
npx esbuild qr-entry.js --bundle --format=esm --platform=browser --target=es2020 --minify --legal-comments=eof --outfile=qrcode-generator.mjs
```

Copy the files here, keep the comment at the top, update the version above,
and test sign-in, a check-in and the QR code before merging.
