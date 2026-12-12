# Closeteca — Arquitectura

```
closeteca/
├─ apps/
│  ├─ mobile/        Expo SDK 58 · React Native 0.88 · Expo Router · React Compiler
│  └─ web/           Next.js 16 · landing de escritorio + QR + redirección a tiendas
├─ packages/
│  └─ core/          @closeteca/core — dominio puro en TypeScript, sin dependencias de UI
│                    (tipos, taxonomía, colada, outfits, tallas, estadísticas, i18n, tokens)
├─ supabase/
│  ├─ migrations/    Postgres + RLS (perfiles, prendas, usos, outfits, social, mercado)
│  └─ functions/     Edge Functions (Deno): scan-garments, remove-background, import-garment,
│                    import-order, suggest-outfits, delete-account
└─ docs/
```

## Principios

1. **El dominio vive en `@closeteca/core`.** Las reglas (cuándo una prenda va al cesto, cómo se
   puntúa un outfit, cómo se convierten tallas) se escriben una vez y las usan la app, la web y
   las Edge Functions. Sin React, sin red, testeable.
2. **Local-first.** La app funciona sin red: el estado vive en el dispositivo (Zustand persistido)
   y se sincroniza con Supabase cuando hay conexión. El armario es tuyo, no del servidor.
3. **La IA siempre tiene plan B.** Si no hay claves o red, el escaneo usa el modo demo y los
   outfits se generan con el motor local. La IA mejora la experiencia; no la sostiene.
4. **Privado por defecto.** RLS en todas las tablas; la visibilidad social es opt-in por prenda.

## App móvil

| Pieza | Elección | Por qué |
|---|---|---|
| Navegación | Expo Router con `NativeTabs` | Barra de pestañas nativa real: Liquid Glass en iOS 26, Material 3 en Android |
| Estilos | `StyleSheet` + tokens de `@closeteca/core` + `useTheme()` | Cero dependencias frágiles, funciona en iOS/Android/web, tema conmutables en caliente |
| Animación | Reanimated 4 + `react-native-worklets` | Animaciones en el hilo de UI, transiciones de layout |
| Imágenes | `expo-image` | Caché en disco, transiciones, blurhash |
| Iconos | `expo-symbols` | SF Symbols en iOS, Material Symbols en Android y web |
| Estado | Zustand 5 + persistencia en AsyncStorage | Simple, rápido, persistente, funciona en web |
| i18n | i18next + `expo-localization` | ES, EN, FR, IT, DE y PT con detección del dispositivo y cambio en caliente |
| Cámara | `expo-camera` + `expo-image-picker` + `expo-image-manipulator` | Foto, galería, recortes |
| Recorte en el móvil | ML Kit Subject Segmentation (Android, módulo local `subject-cutout`) | Vista previa del escaneo sin fondo |
| Tiempo | Open-Meteo (sin clave; crédito CC BY 4.0 al pie del perfil) + `expo-location` | Outfits según temperatura y lluvia |
| Backend | `@supabase/supabase-js` | Auth, Postgres, Storage, Realtime, Edge Functions |

**Funciones encendidas** (`FEATURES` en `@closeteca/core/features`): lo que aún no funciona de
principio a fin no se ve en la app, porque Apple rechaza funciones a medias o "próximamente" (guía
2.1). Ahora mismo están apagados el mercado (`marketplace`: la pestaña Mercado de Social, "¿La
vendes?" y las fichas de anuncio) y la suscripción Pro (`subscriptions`: la tarjeta de Pro del
perfil). El código se queda; para enseñarlo, cambia el valor a `true`.

### Probar en Android

Sin Android Studio: el SDK vive en `~/Android/Sdk` (`cmdline-tools`, `platform-tools`, `emulator`,
`cmake;3.31.6` y la imagen `system-images;android-36;google_apis_playstore;x86_64`) y el JDK 17 en
`~/Android/jdk-17*`, fuera de AppData. React Native 0.88 compila con el SDK 37, build-tools 37 y el
NDK 27.1; Gradle los descarga solo la primera vez. `node scripts/android.mjs`:

- `emulator`: arranca el dispositivo virtual `closeteca` (un Pixel 8) y lo crea si no existe.
- `apk`: APK de release contra Supabase en la nube. Expo lee `.env.local` antes que
  `.env.production`, así que el script exporta antes los valores de producción. Va firmada con la
  clave de depuración: sirve para probar en un móvil, no para la Play Store (eso lo hará EAS).
  Con `--local` apunta al Supabase local de `.env.local`: para probar en el emulador una función
  sin desplegarla. Sirve `npx supabase functions serve --env-file supabase/functions/.env`, porque
  el runtime de `supabase start` no carga los secretos. Las dos APK salen en la misma ruta y el
  script borra siempre el bundle de JS anterior, porque Gradle no ve el cambio de variables de
  entorno. Aun así, vuelve a generar la de la nube antes de instalarla en un móvil.
- `install`: instala esa APK en el emulador o en el móvil conectado por USB. Con `--local`, además
  reenvía el puerto 54321 al emulador.
- `dev`: build de depuración con Metro y recarga en caliente (`npx expo run:android`). Reenvía el
  puerto 54321 para que el emulador llegue al Supabase local de `.env.local`.

`apps/mobile/android` se genera con `npx expo prebuild` y no se sube a git; `apk` lo regenera cuando
cambia aquello de lo que sale (`app.json`, `package.json`, `locales/`, `plugins/` o los iconos), y no
en cada build, porque Gradle lo recompilaría casi todo. Si quitas un plugin o un permiso, bórralo
antes con `npx expo prebuild --platform android --clean`. Los textos de
`apps/mobile/locales/*.json` (nombre y permisos) van dentro de `"ios"`: lo que queda fuera también se
copia a los recursos de Android, y el lint de la build de release lo rechaza. En Windows, el
C++ de Reanimated y Gesture Handler genera rutas de más de 260 caracteres: hacen falta las rutas
largas de Windows activadas (una vez, como administrador) y CMake 3.31, cuyo Ninja las entiende; el
script pasa `android.cmakeVersion` a Gradle y avisa si faltan las rutas largas. También en Windows,
`sdkmanager` y `avdmanager` son `.bat` y `cmd` corta los nombres de paquete por los `;`: usa
`--package_file` o comillas dentro de `cmd /c`. Para manejar el emulador sin ratón: `adb exec-out
screencap -p` (captura), `adb shell uiautomator dump` (textos y posiciones) y `adb shell input tap`.
Las notificaciones push aún no funcionan en estas builds: necesitan el proyecto de EAS y las
credenciales de Firebase (LAUNCH, paso 7).

**Ficha de tienda.** Los textos de la App Store están en `apps/mobile/store.config.json` (EAS
Metadata: `eas metadata:push` los sube) y los de Google Play en `apps/mobile/store/google-play.json`
(se pegan en Play Console), en los seis idiomas. `store-listing.test.ts` comprueba los límites de
cada tienda (título 30, subtítulo 30, palabras clave 100 en total, descripción corta 80, larga
4000), los espacios finos del francés y que no prometan nada que la v1 esconde (vender, Pro).
Las capturas salen del emulador con `node scripts/store-screenshots.mjs [es en …]`: pone el idioma
de la app con `cmd locale set-app-locales`, la pantalla a 1080 × 1920 (9:16, lo que pide Google
Play), la barra de estado de demostración (9:41, batería llena) y abre cada pantalla con un enlace
`closeteca://…?shots=1`; ese `shots=1` esconde el aviso «Modo demo» del armario de ejemplo hasta
que se cierra la app. Para la de la maleta, prepara antes un viaje a Oslo (se escribe igual en los
seis idiomas). Quedan en `apps/mobile/store/screenshots/`, que no se sube a git. Las de iPhone
tendrán que salir de un simulador de iOS.

## Pipeline de escaneo (Edge Function `scan-garments`)

```
foto (móvil, lado largo ≤ 2048 px) ──► Storage (bucket privado "scans", carpeta del usuario)
                    │
                    ▼
   0. Cuota: plan gratis = 10 escaneos/mes (tabla usage_events)
   1. Claude Opus 5.5 con visión + salida estructurada (Zod, betaZodOutputFormat)
      → por prenda: nombre en el idioma del usuario, categoría, colores hex, estampado,
        tejido, temporadas, formalidad, estilos, marca solo si se lee, y una caja en píxeles
      → fallbacks: "default" (beta server-side-fallback-2026-07-01) por si hay un rechazo
   2. SAM 3 en fal.ai (opcional, FAL_KEY) segmenta cada caja → máscara
   3. ImageScript (la versión para Deno de deno.land/x: la de npm carga códecs nativos que el Edge
      Runtime no puede ejecutar) recorta y aplica la máscara → PNG transparente (sin fal:
      recorte JPEG) → Storage (bucket privado "garments"), URL firmada
      → con máscara, firma de color y textura del recorte (ver "Duplicados")
   4. La foto original se borra siempre (bloque finally) y se devuelven las prendas
```

**Familia de cada color.** La IA da colores hex y la app les pone familia (`nearestFamily` en
`@closeteca/core/colors`): sin apenas tono (croma en OKLab por debajo de 0,035, o de 0,012 si es muy
claro) es negro, gris o blanco según la luminosidad; si no, la familia del tono de referencia más
cercano en OKLab (varios por familia), pesando más el tono y la saturación que la luz. Así un verde
botella es verde y no marino, y un gris marengo no es oliva. En una prenda vaquera solo el color
principal es «vaquero».

**Vista previa en el móvil.** Mientras la función trabaja, la pantalla de escaneo enseña la foto.
En Android, en menos de un segundo la cambia por la ropa ya recortada sobre el fondo de prenda. Ese
recorte se hace en el propio móvil:
- es un módulo Expo local, `apps/mobile/modules/subject-cutout` (Kotlin), con la segmentación de
  sujetos de ML Kit;
- el modelo no va en el APK: lo descarga Google Play services al instalar la app (meta-data
  `subject_segment` en el manifiesto del módulo), o en el primer escaneo si aún no estaba;
- `cutOutSubjects` (`src/lib/subject-cutout.ts`) devuelve un PNG recortado a lo que hay en la foto,
  o `null` en iOS, en la web, sin Play services o mientras baja el modelo, y entonces se queda la foto.

Es solo una vista previa: no separa prendas ni se guarda; los recortes de cada prenda siguen
saliendo de la función. En iOS será Vision (`VNGenerateForegroundInstanceMaskRequest`).

El vocabulario que la IA puede usar vive en `supabase/functions/_shared/vocab.ts` (Deno no puede
importar `packages/core`); `packages/core/src/backend-parity.test.ts` falla si se desincroniza.

**Duplicados.** `packages/core/src/signature.ts` resume los píxeles de un recorte transparente en
una firma de 172 caracteres (`garments.image_signature`):
- un histograma de color en CIELAB con reparto suave entre casillas, que no cambia al doblar, colgar
  o fotografiar la prenda desde otro ángulo;
- más una medida de textura, porque rayas, cuadros y estampados cambian de luz de una zona a otra.

La función la calcula solo con máscara: un recorte por caja también describiría la cama. Hay una
copia en `_shared/signature.ts` y el test de paridad comprueba que las dos dan lo mismo.

En la revisión del escaneo, `findDuplicate` (`packages/core/src/duplicates.ts`) compara cada
prenda detectada con el armario de la misma categoría:
- firma de imagen, color (ΔE), estampado, palabras del nombre (sin el nombre de la propia
  categoría) y marca, que suma si coincide y descarta casi todo si no;
- "probable" deja la prenda sin marcar y la tarjeta explica por qué;
- "posible" solo pregunta;
- "probable" exige foto o marca en los dos lados: nombre y color son solo la descripción de la IA.

Los umbrales (0,82 y 0,68) están calibrados con imágenes sintéticas y el escaneo de demo; hay que
ajustarlos con fotos reales.

**Probarla en local sin claves.** El SDK de Anthropic lee `ANTHROPIC_BASE_URL`. Con un servidor que
imite `POST /v1/messages` y devuelva `{"garments": [...]}` como texto, la función se ejecuta
entera con `npx supabase functions serve --env-file <archivo>`, usando
`ANTHROPIC_BASE_URL=http://host.docker.internal:<puerto>`.

Límite conocido: el recorte se hace en la propia función. Con muchas prendas grandes puede
acercarse al límite de CPU de las Edge Functions; si pasa, mover el paso 3 a una cola.

## Quitar el fondo a una prenda (Edge Function `remove-background`)

Una prenda puede conservar el fondo: se escaneó sin fal, o vino de una tienda con el fondo blanco.
El servidor guarda los recortes transparentes como PNG y el resto como JPEG, así que la extensión de
`imagePath` lo dice (`hasBackground`, core). En la ficha de esas prendas, con cuenta, hay un botón
«Quitar el fondo»:

```
POST { imagePath, category, name } ──► comprueba que la foto es de la carpeta del usuario
   0. Cuota: plan gratis = 50 recortes/mes (usage_events, kind "cutout")
   1. SAM 3 en fal.ai con un texto: el nombre en inglés de la categoría ("jeans") y, si no
      encuentra nada, uno más amplio ("pants"); en accesorios, lo que diga el nombre ("Cinturón"
      → "belt"). _shared/sam.ts; el test de paridad comprueba que cubre todas las categorías
   2. Une las máscaras (los dos zapatos de un par), recorta con margen → PNG transparente
   3. Lo guarda junto al antiguo y devuelve la ruta y la firma de color
```

Por qué texto y no una caja: en una foto que ya es un recorte de la prenda, una caja de toda la imagen
hace que SAM 3 elija el fondo; con el nombre de la prenda acierta. La foto viaja dentro de la petición
(base64): ningún enlace a ella sale del servidor. La app firma la ruta nueva con su propio cliente,
cambia la foto de la prenda y borra la antigua en la siguiente sincronización (`markFileRemoval`).
Errores: `no_garment` (no encuentra la prenda, se queda como estaba), `already_cut`,
`quota_exceeded`.

## Importar desde una tienda (Edge Function `import-garment`)

Para la ropa comprada por internet: pegas el enlace del producto, o todo lo que comparte la app de
la tienda, y sale una prenda igual que en un escaneo.

**Compartir a Closeteca (Android).** El plugin de `expo-sharing` (app.json, `android.enabled`,
`text/plain`) pone Closeteca en el menú Compartir de cualquier app. Android abre la app en
`closeteca://expo-sharing`; `src/app/+native-intent.tsx` lo manda a la hoja `/import-link`, que
lee el texto compartido (`src/lib/incoming-share.ts`, `getSharedPayloads`) y lo borra al usarlo. Si
la app estaba cerrada empieza en Hoy y la hoja se abre encima; si no has entrado todavía, el texto
espera a que entres. No usamos `useIncomingShare`: además resuelve el enlace, es decir, descarga la
página desde el móvil sin necesidad. En iOS falta la extensión de compartir, que necesita la cuenta
de Apple Developer y un App Group (LAUNCH, paso 10).

```
texto pegado ──► productUrl (core y _shared/product.ts): el primer enlace, sin rastreo (utm_*, fbclid…)
                    │
                    ▼
   0. Cuota: plan gratis = 30 importaciones/mes (usage_events, tipo 'import')
   1. La función lee la página, solo de internet público: nada de IP, puertos ni nombres locales,
      cada redirección se vuelve a comprobar y, si el DNS apunta a una dirección privada, no se
      pide. Como mucho 8 s y 1,5 MB. Lee lo que las tiendas publican para buscadores y
      previsualizaciones: JSON-LD Product y Open Graph (nombre, marca, precio, moneda, fotos)
   2. La primera foto en JPEG o PNG (se pide así: las CDN mandan WebP a quien lo acepte)
   3. Claude Opus 5.5 describe la prenda con la foto y el texto de la página (marcado como datos,
      nunca como instrucciones) en el vocabulario del armario y la enmarca (puede llevarla un
      modelo); si no es ropa, responde clothing = false
   4. Recorte como en el escaneo (_shared/garments.ts): SAM 3 con fal, caja sin fal; un PNG que ya
      es transparente se queda como recorte. La página y la foto de la tienda no se guardan; una
      foto que no podemos recortar (WebP, AVIF) solo sirve para describir la prenda
   5. La prenda vuelve con la compra: precio, moneda, tienda y enlace
```

**Tiendas que no dejan leer la página.** Muchas tiendas responden 403, 429, una comprobación de
bots o nada a cualquier lector que no sea un navegador. Medido en diciembre de 2026: todo Inditex,
H&M, Arket, COS, Mango, Levi's, Uniqlo, adidas, El Corte Inglés, Decathlon, ASOS, Amazon y otras;
la lista está en `readsOnDevice` (core). Nos identificamos tal cual (`ClosetecaBot/1.0`) y no nos
hacemos pasar por un navegador. Las fotos sí nos las dan: sus CDN (static.zara.net, image.hm.com,
media.mango.com) responden a la función sin problema.

Con esas tiendas la página la lee el móvil (`src/lib/page-reader.tsx`). Un WebView oculto, montado
una vez en el layout raíz, abre el enlace como si lo tocaras, con su user agent de WebView de
siempre. Espera a que aparezcan los datos de producto: el JSON-LD, o el Open Graph unos segundos
más por si el JSON-LD llega después. Entonces copia solo el `<title>`, las etiquetas `<meta>` y los
`<script type="application/ld+json">`, unos 12 kB en Zara, y la app se los manda a la función como
`page`. La función los lee con el mismo `readProduct` y sigue igual: la foto de la CDN, Claude y el
recorte. Si en 20 s no hay datos, la función lo intenta por su cuenta; si tampoco puede, responde
`unreadable`. Si la propia página responde con un error HTTP, el móvil espera solo 5 s, lo que
tarda en recargar una comprobación de bots. Probado en el emulador: Zara y Mango, bien. H&M
también le responde al WebView con un «Access Denied» de Akamai; está por ver si en un móvil de
verdad pasa lo mismo o es que detecta el emulador. No disfrazamos el WebView de Chrome para
saltárnoslo: si una tienda lo bloquea, la prenda sale del enlace.

El WebView solo abre tiendas de esa lista y no sale de la tienda (`staysInShop`: nada de otros
sitios, enlaces de app ni direcciones locales). Además, va en incógnito y sin caché ni cookies de
terceros, no abre ventanas ni ficheros y no hay geolocalización. Lo de la lista importa: en Android,
react-native-webview guarda en Descargas cualquier fichero que la página ofrezca, sin preguntar.
Por eso nunca abre una página que no conocemos.

Si ni el móvil ni la función pueden leer la página, la app rellena la prenda con `guessFromLink`
(core): las palabras del enlace y del texto que comparte la app de la tienda ("ZARA - CHAQUETA
BOMBER NEGRA https://…"), con un aviso para que la revises. El modo demo y los invitados hacen
siempre esto.

## Importar un pedido (Edge Function `import-order`)

Para lo que ya compraste: pegas (o compartes desde la app de correo, en Android) el texto del correo
de confirmación del pedido y entra cada prenda con su talla, su precio, la tienda y la fecha. La
misma hoja `/import-link` decide qué es lo pegado con `importKind` (core): es un pedido si tiene al
menos una prenda con precio y la palabra «pedido» en alguno de los seis idiomas, o dos prendas con
precio; si no, un enlace. El campo es siempre multilínea: uno de una línea convierte en espacios los
saltos de línea de lo pegado, y el pedido se lee línea a línea. El texto pasa a la pantalla de
revisión en memoria (`src/lib/held-order.ts`), no en la ruta.

```
texto del pedido ──► redactOrder (core, en el móvil): fuera bloques de dirección (tras «Dirección de
                     envío», «Lieferadresse»…), el nombre del saludo, correos, teléfonos y números
                     largos, tarjetas, IBAN y la consulta de los enlaces; como mucho 30 000 caracteres
                    │
     invitado / demo ┴─► guessOrder (core): cada línea que nombra una prenda (el mismo léxico que
                    │    guessFromLink) con la talla, el color y el precio de las líneas siguientes;
                    │    solo las que tienen precio, sin repetir, y la fecha más antigua que no sea futura
                    ▼
   0. Cuota: cuenta como una importación (usage_events, tipo 'import')
   1. Claude Opus 5.5 lee el texto (marcado como datos) con salida estructurada: tienda, moneda,
      fecha del pedido y cada prenda en el vocabulario del armario, con su talla tal cual y su
      precio por unidad; se salta lo cancelado o devuelto y lo que no se lleva puesto. Si no hay
      ropa, responde not_clothing. El texto no se guarda
   2. Las prendas vuelven sin foto (la app las dibuja); la talla pasa por sizeFromLabel (core): una
      cifra es talla de calzado en zapatos, cintura en vaqueros y talla EU en lo demás
```

Los límites (30 000 caracteres, 40 prendas) están en `_shared/orders.ts` y en el core;
`backend-parity.test.ts` comprueba que coinciden.

## Estilista IA (Edge Function `suggest-outfits`)

Texto libre ("boda de día en el campo, 24 °C") → un look completo con la ropa del usuario y una
nota corta. Claude solo ve una descripción compacta de cada prenda (sin fotos, precios ni amigos).
La respuesta se valida: ids que existen, disponibles, una prenda por hueco, y look completo.
Si falla, la app usa el motor local. Plan gratis: 3 looks IA al día.

## Cuentas y sincronización

**Acceso.** Email con código de 6 cifras (sin contraseñas ni enlaces que abrir en otro dispositivo),
Apple nativo en iOS (`expo-apple-authentication` + `signInWithIdToken`) y Google (y Apple fuera de
iOS) por navegador con PKCE (`expo-web-browser`). Apple y Google se activan con
`EXPO_PUBLIC_AUTH_PROVIDERS=apple,google` cuando existan las credenciales. La primera vez se elige
nombre y @usuario (`handle_available` comprueba mientras escribes) y se aceptan las condiciones.

**Quién ve qué.** `_layout.tsx` usa `Stack.Protected`: sin backend, la app siempre (modo demo); sin
sesión, la bienvenida y el acceso, o la app con el armario de ejemplo como invitado; con sesión y sin
usuario elegido o sin las condiciones vigentes aceptadas, la pantalla de usuario; con sesión, la app.

**Local-first.** El dispositivo manda en lo que ves; cada cambio entra en una cola (`outbox`) y se
sube cuando hay sesión y red (al cambiar algo, con 1,5 s de margen; al volver a primer plano; cuando
otro dispositivo cambia algo, ver abajo; y como red de seguridad cada 3 min con la app abierta, o
cada 15 min mientras la sincronización en vivo está conectada). Después se bajan las filas cambiadas desde el último cursor
(`updated_at`, puesto por el servidor, con 5 s de solape) y se fusionan: gana la última escritura,
salvo lo que sigue en tu cola, que gana a una copia más vieja del servidor. Los borrados son
lápidas (`deleted_at`) que solo ve su dueño. Las reglas puras están en `@closeteca/core/sync` con
tests; la parte de red en `apps/mobile/src/lib/sync.ts`.

- Al entrar desde la demo o como invitado, el armario de ejemplo se queda atrás (sus ids no son
  UUID) y lo que hayas creado tú se sube. Si entra otra persona en el mismo dispositivo, se empieza
  de cero.
- Al cerrar sesión se intenta subir lo pendiente y se borra el armario del dispositivo.
- Eliminar cuenta (`delete-account`) borra las fotos de los buckets y el usuario; todo lo demás cae
  en cascada. Lo exigen App Store y Google Play.
- Descargar mis datos (RGPD, acceso y portabilidad): `export_my_data()` devuelve en un JSON todo lo
  que guardamos de ti. Exporta las filas enteras, así que las columnas nuevas entran solas. Deja fuera
  los campos internos, el token de push y la copia del contenido ajeno que guarda una denuncia; a las
  demás personas las nombra por su @usuario. La app añade enlaces firmados de 7 días a cada foto
  (`@closeteca/core/export`) y comparte el archivo con la hoja del sistema (en la web, lo descarga).
  Si añades una tabla con datos de una persona, añádela también a la exportación.
- Las fotos recortadas viven en el bucket privado `garments`; la app guarda su ruta y pide URLs
  firmadas de un año, que renueva un mes antes de caducar.
- Una fila que Postgres rechaza por sus datos se descarta de la cola (con aviso en consola) para
  que no bloquee el resto.
- **Límite de prendas** (plan gratis, 150; Pro sin límite): la app no deja pasar de ahí (la pestaña
  Escanear avisa cuando quedan 20 y se bloquea al llenarse; la revisión del escaneo desmarca lo que
  no cabe), con las reglas en `@closeteca/core/plans`. En el servidor, un trigger en `garments`
  rechaza con `garment_limit_reached` una prenda nueva o recuperada de la papelera si no cabe
  (editar las que ya tienes siempre funciona). Si pasa (una versión vieja, dos móviles añadiendo sin
  conexión), esa prenda se queda en la cola y sube cuando hay sitio, en vez de perderse.
- **En vivo entre dispositivos** (`apps/mobile/src/lib/live.ts`): cuando cambian tus prendas, tus
  registros de uso, tus conjuntos, tu plan, tu pasaporte de tallas, tu viaje o tu perfil, un trigger
  manda un aviso sin datos (`realtime.send`) a tu canal privado de Realtime `sync:<tu id>`: uno por
  sentencia, no por fila. Cada dispositivo abierto escucha su canal y, al oírlo, hace la
  sincronización normal. La actividad nueva avisa igual a quien la recibe (evento `activity`), y la
  campana y Social se actualizan solas. Solo tú puedes escuchar tu canal y nadie puede escribir en
  él (políticas en `realtime.messages`). Al reconectar se sincroniza para recuperar lo perdido.

## Social

- **Seguir**: `follows` tiene estado `pending`/`accepted`. Un disparador decide al insertar: cuenta
  pública → aceptado; privada (por defecto) → solicitud. Al hacerse pública se aceptan las pendientes.
- **Privacidad por columnas**: `garments` solo lo lee su dueño. Los demás leen con la función
  `shared_garments()`, que devuelve lo que se ve (nombre, marca, colores, tienda, enlace…) y nunca
  notas, precio, estado de la colada ni a quién se ha prestado. Una cuenta privada no enseña nada a
  quien no la sigue, ni siquiera sus prendas públicas. Las imágenes siguen la misma regla en Storage.
- **Feed**: `wear_logs` de hoy y ayer de quien sigues, con `wear_log_likes` y `wear_log_comments`
  (280 caracteres). Las prendas que no te dejan ver cuentan como "y N prendas que no comparte".
- **"¿De dónde es?"**: `where_from_questions` con respuesta de texto, tienda y enlace (`https`
  validado). Un disparador impide reescribir la pregunta o que quien pregunta se responda. Los
  enlaces salen con `utm_source=closeteca`; la afiliación se añadirá en `shopLink` (core).
- **Seguridad**: `blocks` corta los seguimientos en los dos sentidos y oculta el perfil;
  `reports` guarda una copia del contenido denunciado aunque luego se borre. Las denuncias se
  revisan en el panel de moderación (abajo).
- **Modos**: con sesión iniciada la app usa Supabase (`useSocial`, sin persistir, con cambios
  optimistas); sin sesión o en la build de demo usa los amigos de ejemplo. Ambos producen los mismos
  tipos (`SocialPerson`, `FeedPost`) de `@closeteca/core/social`.
- **Web pública** (`apps/web`, `/[lang]/u/[handle]`): lee la función `public_profile()` con la
  clave anónima (solo prendas públicas de cuentas públicas), en caché unos minutos (`'use cache'`).
  La imagen OG se genera con `next/og` y las fuentes de `apps/web/assets/fonts`. Sin variables de
  Supabase enseña los perfiles de ejemplo.

## Moderación

App Store (guideline 1.2) exige revisar las denuncias en 24 horas. El panel está en la app, bajo el
perfil, y solo lo ven las cuentas de `moderators`.

- **Quién modera**: la tabla `moderators` solo se escribe con la clave de servicio o desde el
  editor SQL de Supabase. Para añadir a alguien:
  `insert into public.moderators (user_id) select id from public.profiles where handle = '<usuario>';`
  Para quitarlo, borra su fila. Todas las funciones del panel comprueban `is_moderator()`.
- **Cola** (`moderation_queue()`): denuncias abiertas con el contenido tal como está ahora (o la copia
  si ya no existe), la cuenta responsable y sus medidas anteriores. La app agrupa las denuncias sobre
  lo mismo en un caso y ordena por plazo (`groupQueue`, `slaStatus` en `@closeteca/core/moderation`):
  rojo si ha vencido, dorado en las últimas 4 horas.
- **Decisiones** (`resolve_report()`), que cierran todas las denuncias abiertas sobre lo mismo:
  - *Descartar*: no incumple las normas.
  - *Retirar contenido*: borra el comentario o la pregunta; una prenda se marca `moderated_at` y deja
    de verse fuera del armario de su dueño (ni en la app ni en la web).
  - *Suspender cuenta*: retira lo denunciado y suspende al autor (`profiles.suspended_at`). Se cierran
    todas sus denuncias abiertas; lo demás que escribió queda oculto mientras dure la suspensión.
- **Suspensión**: la cuenta desaparece de búsquedas, perfiles, feed, comentarios, preguntas y de su
  página web, y no puede seguir, dar me gusta, comentar ni preguntar. Su armario, conjuntos y planes
  siguen funcionando, y la app le muestra un aviso en Social. Se levanta desde la pestaña
  *Suspendidas* (`lift_suspension()`). Nadie puede cambiar su propia suspensión ni `moderated_at`.
- **Registro**: `moderation_log` guarda cada decisión (quién, qué, nota interna) aunque luego se borre
  la denuncia o el contenido.

## Actividad y notificaciones

- **Actividad** (`public.activity`): la escriben triggers de la base de datos cuando alguien te pide
  seguirte, acepta tu solicitud, empieza a seguirte, comenta o da me gusta a tu outfit, te pregunta de
  dónde es una prenda o te responde. Deshacer la acción (dejar de seguir, quitar el me gusta, borrar el
  comentario) borra el aviso. Nadie puede insertar a mano; cada uno solo ve lo suyo, y lo de cuentas
  bloqueadas o suspendidas no se ve. La app lo muestra en la campana de Social (`/activity`) y lo
  marca como leído al verlo (`mark_activity_read()`). Tipos, rutas y textos: `@closeteca/core/activity`.
- **Push**: al crearse un aviso, el trigger `activity_push` llama por `pg_net` a la Edge Function
  `send-push` (solo si el destinatario tiene algún dispositivo). La función comprueba el secreto
  compartido, las preferencias (`profiles.push_prefs`: todo menos los me gusta por defecto), bloqueos y
  suspensiones, y envía a cada dispositivo en su idioma por el servicio de Expo, con el número de no
  leídos como insignia y la ruta en `data.url`. Los dispositivos que Expo da por desinstalados se borran.
  Los textos de la función son copia de los de la app (`_shared/activity.ts`); el test de paridad avisa.
- **Dispositivos** (`push_tokens`): la app pide permiso desde Actividad o desde el perfil, guarda el
  token con `register_push_token()` y lo quita al cerrar sesión. En la web no hay avisos.
- **Puesta en marcha** (una vez por entorno):
  1. Crear el proyecto de EAS (`npx eas init` en `apps/mobile`, guarda `extra.eas.projectId` en
     `app.json`) y subir las credenciales de APNs (Apple) y FCM (Firebase) con `npx eas credentials`.
     Sin `projectId` la app muestra que los avisos llegarán en la app de la tienda.
  2. Elegir un secreto largo y guardarlo en los dos lados:
     `npx supabase secrets set PUSH_WEBHOOK_SECRET=<secreto>` y, en el editor SQL,
     `select vault.create_secret('<secreto>', 'push_webhook_secret');`
  3. Decirle a la base de datos dónde está la función:
     `select vault.create_secret('https://<proyecto>.supabase.co/functions/v1/send-push', 'push_function_url');`
  Sin esos dos secretos de Vault el trigger no llama a nada y la actividad sigue funcionando en la app.
- **Recordatorios locales** (`@closeteca/core/reminders`, `apps/mobile/src/lib/reminders.ts`): los
  programa el propio móvil, así que funcionan en modo demo, sin cuenta y sin conexión. Cada vez que
  cambian el armario, el plan o las preferencias, y al entrar y salir de la app, se vuelven a calcular
  desde cero (`planReminders`):
  - *Cesto lleno*: con 8 prendas o más en el cesto, a las 19:00 y como mucho cada 3 días.
  - *Tiempo y outfit*: la próxima mañana (7:30) con tormenta, nieve, lluvia, frío, calor o una bajada
    fuerte de temperatura (`weatherAlert`), con el outfit de ese día. El outfit anunciado se guarda
    (`dayPins`) para que Hoy enseñe el mismo.
  Se activan por tipo en el perfil (por defecto, los dos), comparten el permiso de notificaciones y el
  canal de Android `reminders`. En la web no hay.
  - *La hora* se elige en el perfil, en este móvil (`settings.reminderTimes`), a saltos de media hora
    (`REMINDER_TIME_OPTIONS`): el cesto, de 9:00 a 23:00; el outfit, por la mañana (5:00–11:30) para
    ese mismo día o por la tarde (18:00–22:30), y entonces sale la víspera con el outfit del día
    siguiente ("Mañana llueve: aquí tu outfit"). Al mediodía no se ofrece: el día ya va por la mitad y
    aún es pronto para saber qué pedirá mañana.

## Outfits

- **Motor local (`@closeteca/core/outfits`)**: genera candidatos (parte de arriba + abajo +
  calzado, o vestido + calzado, + capa si hace frío) solo con prendas disponibles y puntúa
  armonía de color, coherencia de formalidad, adecuación al tiempo, frescura (días desde el último
  uso) y afinidad con tu ADN de estilo. Determinista con semilla: "otra" da otro resultado.
- **Outfit de hoy** (`outfitForDay`, `fixedForDay`): si planificaste el día, Hoy enseña ese outfit;
  si no, el que anunció el recordatorio de la mañana; si no, una sugerencia. Las prendas fijadas
  tienen que seguir limpias; si alguna no lo está, se sugiere otro. "Otra opción" suelta lo fijado
  hasta el día siguiente.
- **Estilista IA (Edge Function `suggest-outfits`)**: recibe el inventario compacto, el tiempo, la
  ocasión y el historial; Claude elige entre las prendas reales (ids validados) y explica el porqué.
- **Maleta de viaje** (`@closeteca/core/trip`, pantalla `trip.tsx`): el destino se busca en el
  geocodificador de Open-Meteo, en los seis idiomas a la vez (`searchPlaces`): solo reconoce un nombre
  en el idioma que se le pide, y un destino se escribe a menudo con su nombre local («Lisboa»,
  «Wien»). Lo hallado solo en otro idioma entra por población (`mergePlaces`) y se vuelve a pedir
  por su id en el de la app; las entradas que se leen igual salen una vez. Su tiempo sale de la
  previsión hasta 16 días vista y, más allá (o
  si la previsión devuelve un día vacío, lo que suele pasar con el último), del que hizo esos días el
  año pasado (API de archivo; la lluvia en mm pasa a probabilidad). `packTrip`
  usa el mismo motor día a día con la ropa limpia de salida (todo salvo lo prestado o en el
  arreglo) y limita la maleta: pantalones (uno cada tres días), dos calzados, dos capas y siete
  partes de arriba; si no bastan, propone poner una lavadora y, solo como último recurso, mete más.
  "Añadir a mi planificador" mete sus días en `planned_outfits` con `locked`, y volver a planificar
  la semana los respeta.
- **El viaje en todos tus móviles** (tabla `trips`): una fila por persona con el viaje entero en
  JSON (máx. 64 KB), que viaja como el perfil: la marca `trip` del outbox lo sube completo al
  cambiarlo o al marcar una prenda de la maleta, y cada sincronización lo baja. `mergeTrip` decide:
  gana un cambio local sin subir; sin fila en el servidor (un viaje de antes de sincronizarse), se
  sube; una fila con `trip = null` es un viaje borrado y lo borra aquí; uno que esta versión no sabe
  leer (`parseTrip` lo valida campo a campo) deja el del móvil. Solo lo ve su dueño, ni quien le
  sigue.
- **Tu año en el armario** (`closetWrapped` en `@closeteca/core/wrapped`, pantalla `wrapped.tsx`): el
  resumen del año sale solo del registro de lo puesto (un registro por día; hacen falta 7 días). En
  enero cuenta el año anterior; el resto del año, el actual hasta hoy. Las prendas más puestas y el
  color del año dejan fuera calzado y complementos (van todos los días); la mejor compra pide tres
  usos; «lo que no te pusiste» solo cuenta lo que llevaba 60 días en el armario. Cada tarjeta es 4:5 y
  se comparte como imagen (`react-native-view-shot` + `expo-sharing`, `lib/share-image.native.ts`);
  en la web, que no tiene esa captura, se comparte el enlace. Se anuncia en Hoy en diciembre y
  enero, y está siempre en el perfil.
- **Diario** (`@closeteca/core/diary`, pantalla `diary.tsx`): un calendario por meses (de lunes a
  domingo) con la prenda principal de cada día (`coverGarment`: vestido, si no la parte de arriba,
  si no la capa…). Llega hasta un año atrás, o más si hay registros más antiguos. Un día pasado se
  apunta, se cambia o se borra con `setDayWear`, que solo corrige `wear_logs` (un día vaciado se
  sincroniza como borrado) y no toca la colada; hoy pasa por `logWear`, que sí mueve las prendas a
  «puesta». Si el día estaba planificado, «Llevé lo planificado» lo apunta de un toque, y un outfit
  repetido dice cuándo te lo pusiste antes (`sameOutfitDays`).
- **¿Me lo compro?** (`checkPurchase` en `@closeteca/core/purchase`, pantalla `should-i-buy.tsx`):
  la prenda se describe (tipo, color y precio) o llega de la revisión de un enlace de tienda
  (`lib/purchase-candidate.ts` la pasa en memoria; si la pantalla se recarga, vuelve el formulario).
  Cuenta con cuántas prendas de cada hueco combina (`goesWith`: armonía de color, formalidad a dos
  puntos como mucho y una temporada en común), busca las iguales (`isSimilar`: tipo, color y
  estampado; el vaquero cuenta como liso), mira si llena un hueco (`closetGaps`) y saca tres looks
  con ella con el generador, todo como si estuviera limpio y en su temporada. Los usos al año salen
  de los últimos 90 días (mínimo 14 apuntados): los usos de su categoría por día, repartidos entre
  esas prendas y la nueva. Veredicto: dos parecidas o más, «ya tienes algo así»; llena un hueco o
  combina con la mitad sin parecerse a nada, «buena compra»; si no, «piénsatelo».

### Widget de Android: el outfit de hoy

`react-native-android-widget` (no `expo-widgets`: en Android no deja abrir la app al tocarlo, no se
redibuja solo y su plugin añade ya a iOS una extensión con App Group). El widget es
`src/widget/outfit-widget.tsx`, un árbol sin estado que Android pinta. Lleva el día, el título de Hoy
(«Tu outfit de hoy» o «Hoy llevas») y los grados, si hay pronóstico de verdad. Debajo van las prendas
sobre el fondo de prenda del tema: en una fila o, si el widget es alto, en rejilla (`arrange` elige
las filas que las dejan más grandes). La cabecera crece con el tamaño de letra del móvil. Tocarlo abre
la app.

- **Qué enseña:** `lookForDay` (core) da lo mismo que Hoy. Primero, lo que apuntaste ese día. Si no
  apuntaste nada, el outfit planificado, el del recordatorio o la sugerencia para el tiempo.
- **Dibujos y fotos:** las prendas sin foto salen con `garmentSvg` (core). Es el mismo dibujo que
  `GarmentArt`: los dos salen de `garmentDrawing`. Las prendas con foto usan una copia de 256 px del
  recorte, guardada en `documents/widget-cutouts/`. Se hace una vez por foto; las URL firmadas duran
  un año, así que vale también sin la app abierta.
- **Cuándo se redibuja:** `index.ts` registra la tarea en segundo plano antes de Expo Router. Android
  la llama al añadir el widget, al cambiarle el tamaño y cada 30 minutos (`updatePeriodMillis`, que
  despierta al móvil), aunque la app esté cerrada. Lee el armario guardado (espera a que cargue), así
  que pasada la medianoche cambia al outfit del día nuevo en menos de media hora. Con la app
  abierta, `useOutfitWidget` lo redibuja en cuanto cambia el outfit, el tema o el idioma.
- **Tema y textos:** sigue el tema elegido en la app; con «Sistema», Android elige entre claro y
  oscuro. Las fuentes son las de la app (plugin `fonts`). El nombre del selector de widgets se
  traduce en `locales/*.json` (`android`), y su valor por defecto está en
  `plugins/with-android-strings.js`. La vista previa del selector es una captura del emulador
  (`assets/widget/outfit-preview*.png`): `plugins/with-android-drawables.js` pone la española por
  defecto y la inglesa en `drawable-b+en-xxhdpi`. Si cambia el diseño del widget, hay que capturarlas
  de nuevo.
- **Añadirlo:** desde Perfil → Widget, con el diálogo del launcher (`requestPinWidget`), o a mano en
  la pantalla de inicio.
- **En iOS** está pendiente. Será `expo-widgets` (SwiftUI), con línea de tiempo, y necesita la
  cuenta de Apple Developer y el App Group. `garmentSvg` y `lookForDay` ya están en el core para
  reutilizarlos.

## Idiomas

La app habla español, inglés, francés, italiano, alemán y portugués de Portugal, en el registro
de tú en todos.

- **Textos.** Un diccionario por idioma en `packages/core/src/i18n/`; el español es el original y
  los demás tienen su tipo (`Messages`). `i18n.test.ts` comprueba que todos tienen las mismas
  claves, los mismos `{{valores}}` y etiquetas, y que el francés lleva espacio fino antes de
  `? ! : ;` y dentro de « ».
- **Qué idioma.** El primero de los idiomas del móvil que hablamos (`pickLocale`); si no hablamos
  ninguno, inglés. En Perfil se elige «Sistema» o uno de los seis. Android 13+ también lo deja
  elegir en los ajustes de la app (`supportedLocales` de `expo-localization`).
- **Plurales y fechas.** i18next recibe la etiqueta completa (`LOCALE_TAGS`): con `pt-PT` «0
  peças» es plural, como en Portugal (en Brasil sería singular). Fechas, precios y horas usan la
  misma etiqueta.
- **Textos del sistema** (permisos de iOS, nombre del widget de Android): `apps/mobile/locales/`.
- **Servidor.** `_shared/locale.ts` copia la lista de idiomas para las Edge Functions (el test de
  paridad avisa). Claude escribe nombres y tejidos en el idioma de quien escanea o importa: el
  prompt le da ejemplos de tejidos en ese idioma (`writeIn`; con ejemplos en inglés contestaba
  «cotton» en un armario en español), y si aun así llega una sola palabra en inglés, `localMaterial`
  la traduce. Esos nombres son los que entiende `care.ts` (lo comprueba el test de paridad). Las
  notificaciones van en el idioma de cada móvil; `profiles` y `push_tokens` guardan uno de los
  seis (`supported_locale()` convierte cualquier otro en inglés). El correo del código elige
  asunto y texto por el idioma con el que se creó la cuenta.
- **Enlaces de tienda.** `guessFromLink` entiende las palabras de los seis idiomas, también las
  compuestas del alemán («Lederjacke» es una chaqueta y «Jeansjacke», además, vaquera).
- **Armario de ejemplo.** Las prendas de muestra (las tuyas, las de los amigos y las del escaneo de
  demo) están escritas en español; `demo-text.ts` las nombra en los otros cinco idiomas, con su tejido
  y la talla única. Sin cuenta (demo o invitado), `localizeDemo` las renombra al cambiar de idioma,
  salvo lo que haya escrito el usuario; con cuenta nunca se tocan.
- **La landing** (`apps/web`) habla los mismos seis, en `/es`, `/en`, `/fr`, `/it`, `/de` y `/pt`
  (`dictionaries/`, uno por idioma). `proxy.ts` manda la raíz al idioma del navegador: español si
  no dice ninguno, inglés si solo pide idiomas que no hablamos. Se cambia en el menú de la cabecera
  o en el pie, sin salir de la página.
- **Añadir un idioma:** su diccionario y su entrada en `MESSAGES`, `LOCALES`, `LOCALE_NAMES` y
  `LOCALE_TAGS`; su `locales/<xx>.json` y su código en `app.json`; `_shared/locale.ts` y
  `ACTIVITY_COPY`; una migración que lo admita en `supported_locale()` y en los dos `check`; la
  plantilla del correo; sus palabras en `links.ts`; el armario de ejemplo en `demo-text.ts`; y su
  diccionario de la landing.

## Legal

- **Páginas** en la landing: `/privacy`, `/terms` y `/delete-account` (la URL
  que pide Google Play). El texto vive en `apps/web/src/app/[lang]/legal-content.ts` y describe lo
  que hace el código: si cambias qué datos se guardan o a quién se envían, cámbialo también allí.
  Está en español e inglés; en francés, italiano, alemán y portugués la página sale en su idioma con
  el texto inglés y un aviso, hasta que un abogado revise cada traducción. La app abre la del idioma
  de cada uno.
  Los datos del titular salen de variables del servidor (`LEGAL_*`); sin ellas, corchetes y un
  aviso de borrador. El aviso desaparece con `LEGAL_REVIEWED=true`, tras revisarlo un abogado.
- **Aceptación** (App Store, guía 1.2): `TERMS_VERSION` en `@closeteca/core` es la fecha del último
  cambio importante. Al crear la cuenta hay que marcar la casilla; `accept_terms()` guarda la
  versión y la hora del servidor en `profiles` (un trigger impide escribirlas de otra forma). Si
  subes `TERMS_VERSION`, todos verán "Hemos actualizado las condiciones" hasta aceptarlas.
- **Ubicación**: a Open-Meteo solo le llega la posición redondeada a un decimal (unos 10 km) y, si
  preparas una maleta, el nombre del destino que buscas.

## Revisión del armario y prendas que salen (`@closeteca/core/resale`)

- **Qué se pregunta** (`exitCandidates`): las prendas que llevas 180 días sin ponerte (las que
  nunca te pusiste, desde que las compraste o las añadiste), salvo las guardadas, prestadas o en el
  sastre y las que dijiste que te quedas (`keep_until`, seis meses más). Hoy enseña la tarjeta
  cuando hay alguna; la ficha de la prenda, la suya.
- **La revisión** (`review.tsx`): una a una; me la quedo, guardarla de temporada (solo si está
  limpia: `availableActions`), venderla (el anuncio), donarla o regalarla (la hoja de salida) o
  decidir luego. La lista se fija al abrirla.
- **El anuncio** (`listingDraft`, `sell/[id].tsx`): título con marca y talla y una descripción con
  el estado, la talla (y si talla pequeño o grande), los colores, el tejido y la tienda, sin notas
  ni lo que pagaste. Precio orientativo (`suggestedPrice`): un 60, 45 o 30 % del precio de compra
  según el estado (sin estrenar, como nueva, buen estado), un 15 % menos por año, nunca menos del
  15 %. Se comparte como texto; la foto, solo si es un recorte de verdad (un dibujo engañaría).
- **Salir del armario** (`retire`, hoja `leave/[id].tsx`): vendida (con precio opcional), donada,
  regalada o reciclada. La prenda no se borra: pasa a `retired` en el estado de la app (una lista
  aparte, así nada del armario, los outfits ni las estadísticas la ve) y en el servidor lleva
  `retired_at`, `retired_reason` y `retired_price`. Se quitan los outfits guardados que la llevan
  y sale de los días planificados y de la maleta. El historial (`exits.tsx`) suma lo ganado y deja
  devolverla al armario o borrarla.
- **Servidor** (`20261222100000_closet_exits.sql`): `can_see_garment` no enseña a nadie más una
  prenda que salió; el límite del plan gratis (150) solo cuenta las que siguen en el armario, y
  devolver una necesita sitio, como añadirla. Al sincronizar, el armario y el historial se mezclan
  como una lista y se separan por `retired`: una prenda puede cambiar de lista en otro móvil.

## Estadísticas (`@closeteca/core/insights`, pantalla `stats.tsx`)

Se abren desde «Ver todo» en «Tu armario en números» del perfil. Todo se calcula en el móvil con lo
que ya está sincronizado; no hay tablas ni llamadas nuevas.

- **Lo que te pones** (`wearStats`): en 30 días, 3 meses, 12 meses o siempre (`periodStart`, con
  hoy como último día). Cuenta solo las prendas que siguen en el armario. Da la parte del armario
  que te has puesto, los días apuntados, el uso por tipo de prenda (`slotOf`), los colores que
  tienes frente a los que te pones (por el color principal) y las marcas que más te pones («Zara» y
  «ZARA» son una). Las prendas que suman el 80 % de lo que te pones solo se dan con 20 usos o más;
  con menos, lo dicta el azar. Sin nada apuntado en el periodo no se enseña un 0 %, sino el acceso al
  diario: no apuntar no es no ponerse nada.
- **Lo que gastas** (`moneyStats`): los últimos 12 meses naturales por fecha de compra, también lo
  que ya salió del armario (se compró igual), lo recuperado vendiendo en esos meses y el coste por
  uso: el mejor entre las prendas con 3 usos o más y el peor, sin contar lo que llegó hace menos de
  30 días. Solo suma la moneda en la que están la mayoría de los precios (`mainCurrency`).
- **Lo que ya no te pones**: las mismas prendas que pregunta la revisión del armario
  (`exitCandidates`), con lo que costaron, y el botón para revisarlas.
- **Gráficas**: hechas con vistas, sin librería. Columnas de 20 px como mucho con la esquina de
  arriba redondeada; al tocar un mes se lee arriba, y cada columna tiene su texto para el lector de
  pantalla. Los colores de la comparación son los de las prendas (`familyDef`), con un filo fino
  para que el marino y el negro se vean en oscuro; a partir del noveno color se juntan en «Otros».

## Cómo se lava cada prenda y las coladas (`@closeteca/core/care`)

Cada prenda puede llevar lo que dice su etiqueta (`care`): lavadora (a 30, 40 o 60 °C como
mucho), a mano o tintorería, y si puede ir a la secadora. Se rellena desde la fila «Lavado» de la
prenda (hoja `care/[id].tsx`). En la base es la columna `garments.care` (jsonb, con un `check` que
solo deja pasar esa forma) y viaja con la sincronización; los móviles con una versión anterior no
la envían y el upsert no la toca.

- **Sin rellenar** (`inferCare`): se deduce del tejido y del tipo de prenda. El tejido es texto
  libre, así que se buscan palabras en los seis idiomas: cuero y ante a la tintorería, y también los
  abrigos, la ropa de abrigo de lana y la de vestir de lana o seda (formalidad 4 o más); el resto
  de la lana, la seda y el cachemir, a mano; zapatos y accesorios a mano; el
  resto a la lavadora, los blancos a 40 °C y lo demás a 30 °C. El lino, el elastano, los jerséis y
  los vaqueros, sin secadora. La prenda enseña «Deducido del tejido» hasta que alguien lo cambia.
- **Las coladas** (`washLoads`): el cesto se reparte en blancos (blanco y crudo), oscuros (los
  colores con luminancia por debajo de 0,13: marino, granate, vaquero, negro…), colores (el resto
  y las prendas de dos tonos), a mano, tintorería y aparte (zapatos y accesorios sin rellenar, que no
  se sabe cómo se lavan). Cada colada de lavadora va a la temperatura más baja de sus prendas y dice
  cuáles no van a la secadora. «Poner esta colada» mueve solo esas prendas a la lavadora.
- **Al sacar la lavadora** (`hangToDry`): la etapa «Lavadora» dice qué hay que tender.

## Modelo de datos (resumen)

`profiles` · `size_passport` · `garments` · `wear_logs` · `outfits` · `planned_outfits` · `trips` ·
`usage_events` · `follows` · `blocks` · `reports` · `wear_log_likes` · `wear_log_comments` ·
`where_from_questions` · `moderators` · `moderation_log` · `activity` · `push_tokens` · `listings` ·
`offers`

Pruebas de RLS y de sincronización en `supabase/tests/database` (`npx supabase test db`).

Ver `supabase/migrations/` para el esquema completo con políticas RLS.

## CI (GitHub Actions)

`.github/workflows/ci.yml` se ejecuta en cada pull request y en `master`, con dos trabajos:

- **Types, tests, lint and web build**: `npm ci`, `npm run typecheck`, `npm test`, lint de la app y
  de la landing, y `next build` de la landing sin variables (perfiles de ejemplo).
- **Database**: Supabase CLI fijado a la versión 3.5.0, `supabase start` solo con lo que usan las
  pruebas (Postgres, auth, storage), `supabase test db` y `supabase db lint --fail-on error`.

Los tipos generados (`next-env.d.ts`, `.next/types`, `expo-env.d.ts`) están en `.gitignore`: el
`typecheck` de la web ejecuta `next typegen` antes y la app incluye `src/expo-types.d.ts`, así que
también funciona en un clon limpio.

## Variables de entorno

| Variable | Dónde | Para qué |
|---|---|---|
| `EXPO_PUBLIC_SUPABASE_URL` / `EXPO_PUBLIC_SUPABASE_ANON_KEY` | `apps/mobile/.env.local` (desarrollo, fuera de Git) y `apps/mobile/.env.production` (builds) | Conectar la app con Supabase. Sin ellas → modo demo. En local: `http://127.0.0.1:54321` y la clave publicable que imprime `npx supabase start`; en los builds, el proyecto alojado. Las dos son públicas por diseño |
| `EXPO_PUBLIC_AUTH_PROVIDERS` | `apps/mobile/.env.local` | `apple,google` para mostrar esos botones (vacío: solo email) |
| `EXPO_PUBLIC_AUTH_EMAIL` | `apps/mobile/.env.production` | `link` mientras el proyecto alojado use el correo de Supabase, que manda un enlace en vez de nuestro código: la pantalla de acceso pide abrir el enlace. Se quita con el SMTP propio (LAUNCH, paso 8) |
| `SUPABASE_AUTH_EXTERNAL_APPLE_SECRET`, `SUPABASE_AUTH_EXTERNAL_GOOGLE_CLIENT_ID` / `_SECRET` | entorno del CLI / panel de Supabase | Acceso con Apple y Google |
| `ANTHROPIC_API_KEY` | secretos de Supabase | Claude en las Edge Functions |
| `FAL_KEY` | secretos de Supabase | SAM 3 para separar prendas |
| `PUSH_WEBHOOK_SECRET` | secretos de Supabase (y en Vault como `push_webhook_secret`) | Que solo la base de datos pueda pedir envíos a `send-push` |
| `EXPO_ACCESS_TOKEN` | secretos de Supabase (opcional) | Si activas la seguridad reforzada de push en Expo |
| `NEXT_PUBLIC_IOS_URL` / `NEXT_PUBLIC_ANDROID_URL` | `apps/web/.env` | Enlaces de las tiendas en la landing |
| `SUPABASE_URL` / `SUPABASE_ANON_KEY` | `apps/web/.env.local` (desarrollo) y `apps/web/.env.production` (Netlify; las mismas públicas de la app) | Perfiles públicos `/u/<usuario>`. Sin ellas → perfiles de ejemplo. `next.config.ts` las escribe en el código del servidor al compilar, porque las funciones de Netlify no leen los `.env` |
| `LEGAL_OWNER`, `LEGAL_TAX_ID`, `LEGAL_ADDRESS`, `LEGAL_EMAIL` | panel de Netlify (servidor) | Titular del servicio en las páginas legales. No van en el repositorio |
| `LEGAL_REVIEWED` | panel de Netlify (servidor) | `true` cuando un abogado haya revisado los textos: quita el aviso de borrador |

## Producción (web, Netlify)

- **Proyecto:** `closeteca` en Netlify (equipo gratis del fundador), carpeta `apps/web`, en
  [closeteca.netlify.app](https://closeteca.netlify.app) hasta que haya dominio propio.
- **Se publica la rama `web`, no `master`.** El plan gratis trae 300 créditos al mes y cada
  publicación gasta 15; si se acaban, la web se pausa hasta el mes siguiente. Para publicar lo que
  hay en `master`:

  ```bash
  git fetch origin && git push origin origin/master:refs/heads/web
  ```

  Solo cuando cambie algo de la web (`apps/web`, o lo de `packages/core` que usa: perfiles
  públicos, idiomas, siluetas). Los PR no tienen vista previa en Netlify (solo la tendrían los que
  van contra `web`); la compilación ya la comprueba CI.
- **Visibilidad:** la web publicada es pública; cualquier vista previa, solo del equipo de Netlify.
- **Variables:** las públicas van en `apps/web/.env.production`; las `LEGAL_*`, en Netlify →
  Manage → Keys and secrets.

## Producción (Supabase)

- **Proyecto:** `closeteca` (`tqkjpqovfhmiltyqrulz`), en la organización Closeteca, Fráncfort, plan Free.
- **Un solo `config.toml` para los dos entornos.** El bloque `[remotes.production]` cambia lo que en
  producción debe ser distinto: la única redirección permitida es `closeteca://auth-callback`, porque
  Expo Go (`exp://`) y localhost solo sirven para desarrollar.
- **Desplegar.** Con la CLI 3.x, `db push` apunta a la base local si no se le pasa `--remote`:
  ```bash
  npx supabase db push --remote
  npx supabase functions deploy
  npx supabase config push
  npx supabase secrets set --env-file supabase/functions/.env
  ```
- **Plantillas de correo.** Mientras no haya SMTP propio, `config push` falla: el plan Free no deja
  cambiar las plantillas con el correo de Supabase. El resto se sube con una copia de `config.toml`
  sin los bloques `[auth.email.template.*]` (`--workdir <copia> --remote=<ref>`).
- **Enlace de acceso.** El correo por defecto trae un enlace en vez del código. Por eso la app pide el
  código con `emailRedirectTo`: el enlace vuelve a `/auth-callback?code=…` y ese mismo dispositivo lo
  canjea (PKCE).
