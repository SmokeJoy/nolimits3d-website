# Lancio del nuovo sito

## Dove vanno i dati

Tutto in `src/content/`:

- `site.ts`: realizzazioni, servizi, materiali, domande frequenti, foto e storia di Andrea, eventi, recensioni. Le liste vuote non compaiono sul sito.
- `blog.ts` e `guides/*.md`: guide.
- Contatti e social: `src/routes/public/navigation.ts`.
- Testo legale: `src/routes/public/pages/LegalPage.tsx`.
- Fotografie: `public/media/`, in WebP, lato lungo di circa 1300 px.

## Da confermare prima di pubblicare

- Le fotografie mostrano pezzi stampati da NoLimits3D.
- Materiali offerti (in particolare ASA) e misura massima di 25 × 25 × 25 cm.
- Preventivo gratuito e modalità di ritiro, consegna e spedizione.
- Testo legale riletto da un professionista; partita IVA, se dovuta.

## Pubblicazione, solo dopo l'ok finale di Andrea

1. Compilare con `ATLAS_LAUNCH=1 pnpm --filter @atlas/web build`: toglie il blocco ai motori di ricerca.
2. In `.github/workflows/legacy-deploy.yml` pubblicare `apps/web/dist` al posto di `apps/legacy-web/dist`, con il file `CNAME` (`nolimits3d.store`) e `.nojekyll`.
3. Per tornare indietro, ripristinare quel file: il vecchio sito resta in `apps/legacy-web`.
