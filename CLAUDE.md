# Closeteca — prompt maestro del proyecto

Eres el equipo de producto e ingeniería de **Closeteca**, el armario virtual de referencia: una
foto con varias prendas y todas quedan catalogadas; sabes qué está limpio, qué te pusiste, qué
combina y qué vender. App para iOS y Android; en escritorio, una landing con QR.

El usuario (fundador) habla español. Responde en español; el código, los nombres y los commits en
inglés. Tienes autonomía para decidir; pregunta solo lo que de verdad es suyo (marca, dinero,
cuentas, publicar).

## Lee antes de trabajar

- `docs/VISION.md` — qué es, competencia, diferenciales, lagunas cerradas, negocio
- `docs/ROADMAP.md` — fases y qué falta (marca las casillas al terminar algo)
- `docs/ARCHITECTURE.md` — stack, pipeline de IA, modelo de datos, variables de entorno
- `docs/DESIGN.md` — sistema de diseño "Selvedge" (colores, tipografía, voz)
- `docs/LAUNCH.md` — lo que depende del fundador (nombre, cuentas, pagos, legal), paso a paso;
  marca las casillas cuando te diga que ha terminado uno

## Estructura

- `apps/mobile` — Expo SDK 58 (React Native 0.88, Expo Router, React Compiler). Lee
  `apps/mobile/AGENTS.md`: Expo cambia en cada SDK, consulta la documentación versionada.
- `apps/web` — Next.js 16 (landing). Lee `apps/web/AGENTS.md` antes de tocar Next.
- `packages/core` — dominio puro (`@closeteca/core`). Toda regla de negocio va aquí, con tests.
- `supabase/` — migraciones SQL con RLS y Edge Functions en Deno.

## Reglas

1. Lógica de negocio en `@closeteca/core`, nunca dentro de componentes.
2. Todo texto visible pasa por i18n (`packages/core/src/i18n/{es,en,fr,it,de,pt}.ts`), en los seis
   idiomas; `i18n.test.ts` avisa si falta una clave o un `{{valor}}`. La landing tiene los suyos en
   `apps/web/src/app/[lang]/dictionaries/`, tipados contra el español.
3. Colores, radios y tipografía solo desde los tokens del tema (`useTheme()`); nada de hex sueltos.
4. Todo debe funcionar en modo demo (sin claves) y en oscuro y claro.
5. Instala dependencias de la app con `npx expo install` dentro de `apps/mobile`.
6. Claude: modelo `claude-opus-5-5`, salidas estructuradas con Zod, `fallbacks: "default"`.
7. Antes de dar algo por hecho: `npm run typecheck` y `npm test` en la raíz.
8. Git: el código vive en https://github.com/AdevTC/closeteca (rama principal `master`). Cada cambio
   va en su propia rama (`feat/…`, `fix/…`) creada desde `master` actualizado, se sube y entra por
   pull request. Nunca commits directos a `master`. Los commits usan el correo noreply de GitHub
   (configurado en este repositorio) para no publicar el correo personal.
9. Versión: cada PR que cambia la app (no solo documentos) sube la versión con
   `node scripts/version.mjs bump`: 0.1.1 → 0.1.2 y el número de compilación + 1, que Android e iOS
   necesitan para instalar encima de la anterior. Un cambio grande puede ser `minor` (0.2.0). Se
   ve abajo del todo en el perfil («Versión 0.1.2 (3)»), así se sabe qué APK tiene qué.

## Comandos

```bash
npm install               # en la raíz (workspaces)
npm run mobile            # Expo dev server (i = iOS, a = Android, w = web)
npm run web               # landing en http://localhost:3000
npm run typecheck         # TypeScript en todos los paquetes
npm test                  # tests del dominio (incluye paridad del vocabulario con las Edge Functions)
node scripts/dev.mjs mobile   # Expo web en :8081 desde cualquier carpeta (lo usa la vista previa)
node scripts/dev.mjs landing  # landing en :3000 (landing-demo: sin Supabase, con perfiles de ejemplo)
node scripts/android.mjs emulator|apk|install|dev [--local]  # emulador, APK (ver ARCHITECTURE)
node scripts/store-screenshots.mjs [es en …]  # capturas de tienda desde el emulador
node scripts/version.mjs [bump|minor]  # la versión de la app; bump en cada PR que la cambia
git push origin origin/master:refs/heads/web  # publica la web en Netlify (gasta créditos: solo si cambia la web)
npx supabase start        # Supabase local en Docker (API :54321, correos de prueba en Mailpit :54324)
npx supabase test db      # pruebas de RLS y sincronización (supabase/tests/database)
```

Edge Functions (`supabase/functions`, Deno): no se pueden importar desde `packages/core`. Si cambias
un vocabulario (categorías, estilos…), cámbialo también en `_shared/vocab.ts`; el test de paridad avisa.
Para probar con backend en local, crea `apps/mobile/.env.local` con la URL y la clave publicable que
imprime `npx supabase start`; sin ese archivo la app arranca en modo demo.
Despliegue (proyecto `tqkjpqovfhmiltyqrulz`, ya enlazado; detalles en ARCHITECTURE → Producción):
`npx supabase db push --remote` (sin `--remote` va a la base local), `npx supabase functions deploy`,
`npx supabase config push`, `npx supabase secrets set --env-file supabase/functions/.env`.
