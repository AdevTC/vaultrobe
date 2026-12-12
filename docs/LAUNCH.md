# Guía de lanzamiento: lo que tienes que hacer tú

Esto es lo que depende de ti: cuentas, pagos, identidad, decisiones de marca y temas legales. El
código lo llevo yo. Ve en orden: cada paso dice qué desbloquea y qué hago yo cuando lo termines.
Cuando acabes uno, dímelo ("hecho el 3") y marco la casilla.

Reglas que sigo yo:
- Las contraseñas, los códigos de verificación y las claves los pones tú. Yo no escribo claves en
  ningún sitio.
- Las claves van en archivos que Git ignora (`supabase/functions/.env`, `apps/mobile/.env.local`,
  `apps/web/.env.local`). Nunca se suben al repositorio.
- Si me abres sesión en un servicio (en el navegador integrado de esta app o con su comando de login
  en tu terminal), te pido permiso antes de crear algo o enviar un formulario.

Precios: los de diciembre de 2026. Compruébalos al pagar.

---

## 0. El nombre: Closeteca

El nombre anterior, Vaultrobe, ya lo usaba otra app de armario virtual, que además tenía el `.com`.
El nuevo es **Closeteca**: *closet* + *-teca*, como biblioteca (VISION.md explica el nombre y
DESIGN.md el logo; los logos están en `docs/brand`).

Lo que comprobé el 9 de diciembre de 2026:
- **Dominios:** los 15 que miré están libres en los registros oficiales: `.com`, `.app`, `.es`,
  `.net`, `.org`, `.io`, `.co`, `.ai`, `.eu`, `.me`, `.dev`, `.shop`, `.store`,
  `.fashion` y `.style`. El `.es` lo comprobé por DNS, porque Red.es no deja consultarlo de forma
  automática; confírmalo al comprarlo.
- **Tiendas:** ninguna app se llama así, ni en el App Store (España, Estados Unidos, Reino Unido y
  México) ni en Google Play.
- **Web:** buscar "Closeteca" no devuelve nada.
- **Marcas (TMview: la UE y las oficinas nacionales):** no hay ninguna "CLOSETECA". Lo más parecido
  es "CLASETECA", en México, de educación (clase 41), caducada en 2022.
- **Un riesgo:** "closet" es una palabra corriente, y la EUIPO podría ver el nombre poco distintivo
  para una app de armario. Registrarla como marca mixta (nombre y logo) lo refuerza. Que lo valore
  el abogado (paso 13).

Descarté otros candidatos que también tenían los dominios libres: Selvedo y Selvedi (se parecen
demasiado a SELVENDO y SOLVEDI, marcas de software ya registradas) y Sastrino (se parece a ASTRINO,
una marca textil).

- [x] Nombre y logo elegidos: Closeteca.
- [ ] **Compra el dominio cuanto antes** (paso 2): mientras no sea tuyo, cualquiera puede
  registrarlo.

## 1. Cómo vas a facturar

Determina el tipo de cuenta de Apple y Google, Stripe, el IVA y la declaración DAC7 de la
compraventa. Consúltalo con un gestor.

- **Como autónomo:** es lo más rápido. En el App Store aparecerá tu nombre como vendedor.
- **Con una sociedad (SL):**
  - Apple y Google piden el número **D-U-N-S** de la empresa. Es gratis, pero tarda una o dos
    semanas: pídelo con tiempo en
    [developer.apple.com/enroll/duns-lookup](https://developer.apple.com/enroll/duns-lookup/).
  - Las cuentas de empresa de Google Play se libran de la prueba cerrada obligatoria del paso 11.

- [ ] Decidido: autónomo o sociedad.

## 2. Dominio y marca

**Se puede empezar sin dominio.** La web va en un subdominio gratis (paso 9) y `closeteca.com` se
compra más adelante: se añade al mismo proyecto y el subdominio sigue funcionando. Mientras tanto:
- Google se publica con el subdominio (paso 12.4).
- Lo único que de verdad necesita dominio propio es el correo propio (paso 8). Sin él, la gente
  nueva entra con Google; el paso 8 explica una solución provisional.
- Al cambiar al dominio: actualizo `NEXT_PUBLIC_SITE_URL`, los enlaces de la app (`PUBLIC_WEB` en
  `packages/core/src/social.ts`, con una versión nueva) y de las fichas,
  y tú cambias los de la marca de Google (paso 12.4).

- [ ] **Compra `closeteca.com`** (cuando quieras). Recomiendo Cloudflare Registrar, que vende a precio de coste y
  tiene buen DNS: un `.com` cuesta unos 10 $ al año. Si quieres proteger el nombre, compra también
  `closeteca.app` (unos 15 $) y `closeteca.es`. Si Cloudflare no te ofrece el `.es`, cualquier
  registrador español lo vende. La web y los enlaces de la app usan `closeteca.com`.
  - Yo, con tu sesión en Cloudflare: los registros DNS de la web y del correo.
- [ ] **Registra la marca** (no es obligatorio; protege el nombre: nadie más puede usar «Closeteca»
  para una app o un servicio parecido, y te evita tener que cambiarlo si otro lo registra antes):
  - En la EUIPO, para toda la UE: unos 850 € con una clase, 50 € la segunda y 150 € cada una a
    partir de la tercera.
  - O en la OEPM, solo para España: unos 150 € la primera clase por internet (consulta la tabla de
    tasas del año en oepm.es).
  - Antes, busca en [TMview](https://www.tmdn.org/tmview/) que nadie tenga ya una marca igual o
    parecida en esas clases.
  - Clases recomendadas: **9** (app), **42** (software como servicio) y, más adelante, **35**
    (compraventa).
  - Mejor como marca mixta, con el logo (paso 0).

## 3. Supabase (el servidor) — desbloquea: cuentas reales, sincronización y escaneo

Hecho el 9 de diciembre de 2026. Es el proyecto `closeteca` (`tqkjpqovfhmiltyqrulz`), en su propia
organización (Closeteca), con plan Free y región Fráncfort.

1. [x] Cuenta en Supabase.
2. [x] **New project** `closeteca` en **Central EU (Frankfurt)**, plan **Free**.
   - La contraseña de la base de datos está en tu gestor. Si se pierde, se cambia en Project Settings →
     Database; yo no la necesito.
   - El Pro, a 25 $ al mes, conviene antes de lanzar: copias diarias y el proyecto no se pausa por
     inactividad.
3. [x] `npx supabase login` en tu terminal.
   - **Hecho por mí:**
     - Proyecto enlazado, las 15 migraciones aplicadas y las 6 funciones desplegadas (lo último,
       el 11 de diciembre de 2026: el nombre Closeteca, los seis idiomas, el viaje sincronizado, las
       prendas que salen del armario y la función `import-order` de los pedidos).
     - Acceso: solo la app (`closeteca://auth-callback`) puede recibir un inicio de sesión, con un
       código de 6 cifras que vale 15 minutos.
     - La URL y la clave publicable están en `apps/mobile/.env.production`, que es lo que leen los
       builds. Al desarrollar, la app sigue usando el Supabase local.
   - **Pendiente:**
     - **Las plantillas de correo.** En el plan Free, Supabase no deja cambiarlas con su propio correo.
       Hasta el paso 8, el correo de acceso trae un enlace en vez del código: tócalo en el móvil donde
       lo pediste y entras. Ese correo solo llega a los miembros de la organización, es decir, a ti.
     - **Hacerte moderador**, cuando hayas entrado con tu cuenta en la app (paso 7).

## 4. Anthropic (Claude) — desbloquea: escaneo y estilista con IA de verdad

1. [x] Crea la cuenta en [platform.claude.com](https://platform.claude.com) (la antigua
   console.anthropic.com).
2. [x] Saldo: el plan Max trae 100 $ al mes de crédito para la API (vinculado el 9 dic 2026). No
   hay tarjeta guardada ni recarga automática, así que nunca cobra nada: si se acaba el crédito,
   el escaneo se para hasta el mes siguiente. Un escaneo cuesta unos 0,05 $ (unos 2.000 al mes).
   Si algún día hace falta más, añade saldo en **Billing** y pon un **límite de gasto mensual**.
3. [x] En **API Keys**, crea una clave `closeteca-prod` («En otro lugar», que no caduque). Pégala
   en `supabase/functions/.env` (ya existe; si no, cópialo de `.env.example`) detrás de
   `ANTHROPIC_API_KEY=`, sin espacios ni comillas. Si alguna vez se filtra, bórrala en la consola
   y crea otra.
   - **Yo:** subo los secretos (`npx supabase secrets set --env-file supabase/functions/.env`, solo
     con las líneas que tienen valor). Hecho el 10 dic 2026; la clave responde. El escaneo real lo
     pruebas tú desde la app (paso 7).

## 5. fal.ai — desbloquea: recortes transparentes y detección de duplicados por foto

Sin fal.ai, el escaneo funciona igual, pero cada prenda se guarda como un recorte rectangular de la
foto, con su fondo. fal.ai es otro servicio, aparte de Claude: no va incluido en el plan Max.

- **Precio** (comprobado el 11 dic 2026): 0,005 $ por recorte con SAM 3, y se hace un recorte por
  prenda. Se paga con saldo prepagado, sin cuotas: 10 $ dan para unas 2.000 prendas. Si se acaba
  el saldo, las prendas vuelven a guardarse con fondo; nada se rompe.

1. [x] Crea la cuenta en [fal.ai](https://fal.ai) (puedes entrar con Google o GitHub).
2. [x] En **Settings → Credits**, deja el plan en **Pay as you go** (0 $ al mes; los planes
   mensuales no hacen falta) y, en **Add credits**, compra una vez: el mínimo son 10 $. Los
   créditos caducan al año. La recarga automática (**Auto top-up**) solo actúa si la configuras:
   déjala apagada. Con saldo 0, fal rechaza los recortes y la app guarda la foto con fondo.
3. [x] En **API Keys**, crea la clave `closeteca-prod` (permiso **API**; en **Allowed models**, solo
   `fal-ai/sam-3/image`, así no sirve para nada más si se filtrara). Pégala en
   `supabase/functions/.env`, detrás de `FAL_KEY=`, sin espacios ni comillas.
   - Hecho el 12 dic 2026: 10 $ de saldo, sin recarga automática, y la clave en los secretos de
     producción. Probado: SAM 3 recorta la prenda y deja fuera el fondo.
   - **Yo:** la subo a Supabase con los demás secretos y compruebo que el recorte sale sin fondo.

## 6. El secreto del push

1. [ ] En la carpeta del proyecto, ejecuta este comando. Genera un secreto aleatorio y lo añade al
   archivo sin que pase por el chat:
   ```
   node -e "require('fs').appendFileSync('supabase/functions/.env', '\nPUSH_WEBHOOK_SECRET=' + require('crypto').randomBytes(32).toString('hex') + '\n')"
   ```
   - **Yo:** lo guardo también en el Vault de la base de datos, que es donde lo lee la base de
     datos.

## 7. Probarla en tu móvil — desbloquea: la app de verdad en tu Android

Para Android no hace falta ninguna cuenta: compilo la app en tu PC y pruebo en un emulador
(ARCHITECTURE → "Probar en Android").

1. [x] **Yo:** te envío la app de prueba (un APK) conectada al servidor de verdad.
2. [ ] Instálala en tu Android: abre el archivo, permite "instalar apps de fuentes desconocidas" y
   ábrela. Si Play Protect avisa de que no conoce la app, pulsa "Instalar de todos modos".
3. [ ] Pruébala y cuéntame qué falla:
   - Cámara y escaneo.
   - Recordatorios.
   - Entrar con email: de momento el código solo te llega a ti (paso 8).
4. [ ] Más adelante, para las notificaciones push, el iPhone y las tiendas: crea la cuenta en
   [expo.dev/signup](https://expo.dev/signup) y, en tu terminal dentro de `apps/mobile`,
   `npx eas-cli@latest login`.
   - **Yo:** creo el proyecto de EAS, preparo `eas.json` y las credenciales de Firebase para el
     push en Android.
   - Para iPhone hace falta el paso 10 primero.

## 8. Correo propio para los códigos de acceso — desbloquea: que cualquiera pueda entrar

El correo que trae Supabase solo sirve para pruebas: envía a los miembros del equipo y con un límite
por hora muy bajo. Resend necesita el dominio (paso 2).

**Provisional, sin dominio:** una cuenta de Gmail solo para la app (por ejemplo
`closeteca.app@gmail.com`, nunca tu correo personal) con verificación en dos pasos y una
**contraseña de aplicación**. En Supabase → SMTP Settings: host `smtp.gmail.com`, puerto `465`,
usuario y remitente ese Gmail, contraseña la de aplicación (la pegas tú). Gmail deja unos 500 correos
al día: de sobra para empezar. Cuando compres el dominio, pasamos a Resend.

1. [ ] Crea la cuenta en [resend.com](https://resend.com). El plan gratis da 3.000 correos al mes.
2. [ ] En **Domains**, añade tu dominio (por ejemplo `mail.<dominio>`).
   - **Yo**, con tu sesión en el DNS: añado los registros que pide Resend y compruebo que verifica.
3. [ ] Crea una **API key** de envío. En Supabase → Authentication → **SMTP Settings**, activa el
   SMTP propio y rellena:
   - Host `smtp.resend.com`, puerto `465`, usuario `resend`.
   - Contraseña: la API key (la pegas tú).
   - Remitente `no-reply@<dominio>`.
   - **Yo:** subo la plantilla del código (`npx supabase config push`), quito
     `EXPO_PUBLIC_AUTH_EMAIL=link` de `apps/mobile/.env.production` para que la app vuelva a pedir el
     código, y compruebo que llega.

## 9. La web — desbloquea: landing, perfiles públicos, páginas legales y publicar Google

Sin dominio, en un subdominio gratis. Los dos sirven para Next.js 16 y los dos nombres estaban
libres el 12 de diciembre de 2026:
- **Netlify** → `closeteca.netlify.app`. Su plan gratis permite uso comercial. Es la opción si no
  quieres pagar nada.
- **Vercel** → `closeteca.vercel.app`. Su plan gratis (Hobby) es solo para uso personal no
  comercial; una app que va a cobrar Pro necesita el plan Pro (20 $ al mes).

Elegido: **Netlify**. Hecho el 12 dic 2026; la web está en
[closeteca.netlify.app](https://closeteca.netlify.app).

1. [x] Crea la cuenta (con Google) y conecta GitHub con acceso solo a `AdevTC/closeteca`.
2. [x] Importa el repositorio: proyecto `closeteca`, carpeta `apps/web`.
   - Publica la rama **`web`**, no `master`: cada publicación gasta 15 de los 300 créditos
     gratis del mes y a `master` llegan varios cambios al día. Si se acaban, la web se pausa hasta
     el mes siguiente. Los PR no tienen vista previa en Netlify (van contra `master`); la
     compilación de la web ya la comprueba GitHub Actions en cada PR.
   - Publicar es cosa mía, cuando cambie algo de la web que merezca la pena (ARCHITECTURE →
     Producción).
   - Las páginas legales salen como borrador hasta el paso 13 (tus datos y la revisión). Los datos
     `LEGAL_*` van en Netlify → Manage → Keys and secrets, no en el repositorio.

## 10. Apple Developer Program (99 € al año) — desbloquea: iPhone, TestFlight y App Store

Solo hace falta para iPhone. Se puede lanzar primero en Android y darse de alta aquí cuando vayamos
a por iOS. Sin la cuenta no hay App Store ni TestFlight, y desde Windows tampoco se puede instalar
en un iPhone. Apple solo lo regala a organizaciones sin ánimo de lucro, centros educativos y
administraciones.

1. [ ] Necesitas un Apple ID con verificación en dos pasos. Date de alta en
   [developer.apple.com/programs/enroll](https://developer.apple.com/programs/enroll/) como
   particular o como empresa (paso 1). Tarda de uno a dos días; con empresa, más.
   - **Yo**, con tu sesión en App Store Connect:
     - Subo la ficha de la app en los seis idiomas (`apps/mobile/store.config.json`, con
       `eas metadata:push`) y las capturas.
     - Relleno la privacidad.
     - Preparo Sign in with Apple y el push.
   - **Tú:** las descargas de claves y el envío a revisión.

## 11. Google Play Console (25 $ una vez) — desbloquea: Play Store

1. [ ] Date de alta en [play.google.com/console/signup](https://play.google.com/console/signup).
   Hay verificación de identidad.
2. Con una **cuenta personal nueva**, Google exige una **prueba cerrada con al menos 12 personas
   durante 14 días seguidos** antes de publicar. Ve buscando a esas 12 personas: amigos o familia
   con Android. Las cuentas de empresa no lo necesitan.
   - **Yo:** la ficha (textos en `apps/mobile/store/google-play.json`, capturas con
     `scripts/store-screenshots.mjs`), el cuestionario de seguridad de datos y la subida de los builds.

## 12. Entrar con Google (ya) y con Apple (después del 10)

La app ya tiene el botón «Continuar con Google» y el inicio de sesión por el navegador (PKCE);
está apagado hasta que exista el cliente de Google. Es gratis y no necesita la cuenta de Google
Play. Si entras con Google con el mismo correo que ya usas, entras en la misma cuenta.

Para que entre cualquiera, Google pide publicar la app, y publicarla exige una página principal y
enlaces a la privacidad y las condiciones en un dominio propio (pasos 2 y 9). Hasta entonces la app
está en «Prueba»: solo entran los usuarios de prueba que añadas, hasta 100.

**Google**

1. [x] En [console.cloud.google.com](https://console.cloud.google.com), crea un proyecto
   `Closeteca` (ID `closeteca`). Hecho el 12 dic 2026; Google obliga a vincularle una cuenta de
   facturación, pero el inicio de sesión con Google no cuesta nada.
2. [x] Ve a **Google Auth Platform** (o **APIs y servicios → Pantalla de consentimiento**) y
   rellénala:
   - Nombre de la app: `Closeteca`, y tu correo de asistencia.
   - Público: **Externo**.
   - Permisos: no añadas ninguno; los básicos (correo, nombre y foto) ya vienen.
   - No subas logo de momento: con logo, Google pide verificar la marca, y eso tarda días.
3. [x] En **Público → Usuarios de prueba**, añade los correos que vayan a probar (tú ya estás).
4. [x] Con la web (paso 9; vale el subdominio gratis): en **Información de la marca**, pon la
   página principal (`https://closeteca.netlify.app`), la privacidad (`/es/privacy`),
   las condiciones (`/es/terms`) y, como dominio autorizado, el subdominio entero
   (`closeteca.netlify.app`). Sin esos enlaces, Google no deja publicar. Con el dominio propio,
   los cambias por `closeteca.com`. Después, en **Público**, pulsa
   **Publicar la app**. Con los permisos básicos y sin logo no hay revisión.
   - Hecho el 12 dic 2026: está **En producción** y cualquiera con cuenta de Google puede entrar.
     Google confirma que no hace falta verificar nada, porque no pedimos permisos sensibles.
5. [x] En **Clientes**, crea un cliente OAuth:
   - Tipo: **Aplicación web**. Nombre: `Supabase`.
   - **URI de redireccionamiento autorizados**:
     `https://tqkjpqovfhmiltyqrulz.supabase.co/auth/v1/callback`
   - Los «Orígenes de JavaScript» déjalos vacíos.
6. [x] Copia el **ID de cliente** y el **secreto del cliente** en `supabase/.env` (Git no lo
   sube; ya tiene las dos líneas vacías), así:

   ```
   SUPABASE_AUTH_EXTERNAL_GOOGLE_CLIENT_ID=...
   SUPABASE_AUTH_EXTERNAL_GOOGLE_SECRET=...
   ```

   - **Yo:** activo Google en Supabase (`[remotes.production.auth.external.google]` en
     `config.toml`; se sube con una copia sin las plantillas de correo, ver ARCHITECTURE), enciendo el
     botón en la app (`EXPO_PUBLIC_AUTH_PROVIDERS=google` en `.env.production`), subo la versión,
     compilo el APK y te lo instalo. Tú pruebas a entrar: yo no puedo cerrar tu sesión ni entrar
     con tu cuenta de Google.
   - Mientras no tengamos dominio propio, la pantalla de Google dice «para continuar a
     tqkjpqovfhmiltyqrulz.supabase.co». Con dominio, Supabase permite uno propio (es un extra de
     pago del plan Pro); se decide con el paso 2.
   - Opcional: **verificar la marca** para que la pantalla diga «Closeteca» en vez de esa
     dirección. Hay que demostrar que la web es nuestra en Google Search Console (una etiqueta en
     la web, la pongo yo) y enviarla a revisión, que tarda unos días. Si se hace con
     `closeteca.netlify.app`, al pasar a `closeteca.com` hay que repetirla: mejor con el dominio.

**Apple** (después del paso 10)

- [ ] Identificador del servicio y clave `.p8`; te guío cuando lleguemos. En iPhone, Apple exige
  ofrecer «Continuar con Apple» si hay «Continuar con Google».

## 13. Legal

1. [ ] Revisa con un abogado o un gestor los borradores de **privacidad** y **condiciones** que
   estoy escribiendo (`apps/web`).
2. [ ] Dame los datos que tienen que aparecer:
   - Nombre o razón social, NIF y dirección.
   - Un correo de contacto, por ejemplo `hola@<dominio>`.
3. [ ] Compromiso de moderación: Apple exige responder a las denuncias en menos de 24 h. Al
   principio el moderador eres tú.

## Después del lanzamiento

- **RevenueCat**: suscripciones Pro, conectado a App Store Connect y Play Console.
- **Open-Meteo** (el tiempo y la búsqueda de destinos): su API gratuita es solo para uso no
  comercial, y una app con suscripciones o anuncios cuenta como comercial. Antes de cobrar Pro,
  contrata su plan de API en [open-meteo.com/en/pricing](https://open-meteo.com/en/pricing) y dame
  la clave: la paso por una Edge Function para que no viaje dentro de la app.
- **PostHog** (analítica) y **Sentry** (errores): cuentas gratuitas. Yo los integro.
- **Stripe Connect**: pagos de la compraventa. Necesita verificar tu empresa.
- **Awin y Skimlinks**: enlaces de afiliado. Piden la web publicada.
