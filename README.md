# AEROVIS – spletna stran

Statična stran, brez posebnega strežnika. Ob potisku na `master` jo objavi Vercel (aerovis.org).

- `index.html`, `style.css`, `js/site.js` – vsebina, videz, animacije ob drsenju, jezik in tema
- `src/scene.js` – 3D-prikaz različice 2.0 (three.js); zgrajena datoteka je `js/scene.js`
- `model/aerovis-2.glb` – sestavljen 3D-model iz Fusionovega sestava »asembly aerovis«; lijak in pokrov sta iz datotek STL »aerovis 3.0«, ventilator je ilustracija, črna vstopna mreža pa nastane v `src/scene.js`
- `SLIKE/2.0` – renderji različice 2.0, `SLIKE/1.0` – pomanjšane slike različice 1.0
- `video/aerovis-1.0.mp4` – prva različica v akciji
- `video/aerovis-2.0.mp4` – promo video različice 2.0 (3D-prikaz)
- Model avta v promo videu in na slikah iz njega: »Car Concept«, Eric Chadwick / DGG, CC BY 4.0, prebarvan. Navedba mora ostati na strani.
- `fonts/` – Literata, CMU Serif in Jost (SIL OFL) ter Ethnocentric za napis AEROVIS
- Barve za svetlo in temno temo so na vrhu `style.css`

Po spremembi `src/scene.js`:

```
npm install --no-save three@0.188.0 esbuild
npx esbuild src/scene.js --bundle --minify --format=esm --outfile=js/scene.js --legal-comments=eof
```

Za ogled na računalniku zaženi strežnik (na primer `npx serve`), ker 3D-prikaz ne deluje, če datoteko `index.html` samo odpreš.
