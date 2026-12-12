# Closeteca — Hoja de ruta

Cada fase termina con algo que se puede usar y enseñar. Las casillas marcadas ya están en el repo.

## Fase 0 — Cimientos ✅ (esta sesión)

- [x] Investigación de competencia, nombre y posicionamiento (`docs/VISION.md`)
- [x] Monorepo: `apps/mobile` (Expo SDK 58), `apps/web` (Next.js 16), `packages/core`, `supabase/`
- [x] Sistema de diseño "Selvedge": tokens, tipografía, tema oscuro por defecto + claro + sistema
- [x] i18n español / inglés con detección del idioma del dispositivo
- [x] Dominio compartido en `@closeteca/core`: tipos, taxonomía de prendas, máquina de estados de
      la colada, motor de outfits, tallas, estadísticas, ADN de estilo
- [x] Esquema de base de datos con RLS y funciones IA (escaneo y outfits) en Supabase
- [x] Landing de escritorio con QR y redirección a la tienda en móvil

## Fase 1 — MVP personal (el armario funciona solo para ti)

- [x] Armario con filtros (categoría, color, talla, precio, antigüedad, estado) y orden
- [x] Ficha de prenda: estado, usos, coste por uso, compra, enlace, talla
- [x] Colada: cesto → lavando → planchar → disponible, con usos antes de lavar por categoría
- [x] "Hoy me he puesto…" y registro histórico de usos
- [x] Generador de outfits local (sin red) con el tiempo de Open-Meteo
- [x] Planificador semanal
- [x] ADN de estilo y estadísticas
- [x] Flujo de escaneo con revisión de prendas detectadas (modo demo sin claves)
- [x] Autenticación con Supabase Auth: email con código de 6 cifras, Apple nativo en iOS y Google
      por navegador (PKCE), elección de @usuario, modo invitado con el armario de ejemplo
- [ ] Activar Apple y Google (necesitan cuenta de Apple Developer y cliente OAuth de Google).
  Google ya funciona en producción (12 dic 2026), en modo Prueba hasta publicarlo con el dominio;
  falta Apple
- [x] Sincronización local ↔ Supabase (local-first, cola de cambios offline, lápidas, URLs firmadas)
- [x] Sincronización en vivo entre dispositivos abiertos (Supabase Realtime): un aviso sin datos por
  canal privado dispara la sincronización normal; el sondeo queda como red de seguridad
- [x] Funciones `scan-garments` (Claude + SAM 3, recorte transparente, borra la foto) y `suggest-outfits`, con tipos verificados
- [ ] Probar el escaneo real con claves (Supabase, Anthropic, fal) y ajustar el prompt con fotos de
  verdad, y con ellas los umbrales de duplicados. Ya funciona en producción con fal (unos vaqueros y
  su cinturón, 12 dic 2026); falta probar con muchas más fotos
- [x] Quitar el fondo a una prenda que lo conserva (escaneada sin fal o de una tienda): botón en la
  ficha, función `remove-background` con SAM 3 por texto; 50 al mes en el plan gratis
- [x] Eliminación de fondo en el dispositivo como vista previa instantánea, en Android (ML Kit con
  Google Play services, `modules/subject-cutout`)
- [ ] Lo mismo en iOS con Vision (`VNGenerateForegroundInstanceMaskRequest`, iOS 17)
- [x] Detección de duplicados al escanear: firma de color y textura de cada recorte, más color,
  estampado, nombre y marca; lo que seguro ya tienes queda sin marcar y lo dudoso pregunta
- [x] Importar prenda desde un enlace de tienda (lee la página si la tienda lo permite; si no, la deduce del enlace y de lo que comparte la tienda)
- [x] Importar de las tiendas que bloquean lectores (Zara, H&M, Mango…) leyendo la página en el móvil
- [x] Compartir a Closeteca desde la app de una tienda en Android (menú Compartir → hoja de importar)
- [ ] Lo mismo en iOS: extensión de compartir de `expo-sharing` (necesita Apple Developer y un App Group)
- [x] Recordatorios en el móvil: "tienes 8 prendas en el cesto" (19:00, como mucho cada 3 días) y,
  los días de lluvia, nieve, frío o calor, "hoy llueve: aquí tu outfit" (7:30), que es el mismo que
  luego enseña Hoy. Funcionan sin cuenta y sin conexión
- [x] Elegir la hora de los recordatorios (el del outfit, también la víspera por la tarde)
- [x] Widget de Android con el outfit del día y el tiempo (se redibuja solo cada media hora; Perfil → Widget)
- [ ] Lo mismo en iOS con `expo-widgets` (necesita Apple Developer y un App Group)

## Fase 2 — Social

- [x] Pantallas de feed, perfil de amigo y "¿de dónde es?" con datos de demostración
- [x] Seguir / dejar de seguir, solicitudes para cuentas privadas (privadas por defecto), búsqueda de
  personas y visibilidad por prenda (solo yo / amigos / todo el mundo; notas, precio y colada nunca salen)
- [x] Bloquear y denunciar (perfil, prenda, pregunta o comentario), con copia del contenido denunciado
- [x] Hilo "¿de dónde es?" con respuesta en forma de enlace de compra (enlaces etiquetados con UTM)
- [ ] Afiliación real en los enlaces de compra (necesita cuentas en redes de afiliados)
- [x] Outfits del día en el feed (lo que registras que te pones), me gusta y comentarios
- [x] Panel de moderación para revisar denuncias en menos de 24 h (requisito de App Store 1.2): cola
  con cuenta atrás, retirar contenido, suspender y levantar suspensiones, con registro de decisiones
- [ ] Aviso por correo al equipo de moderación cuando llega una denuncia (necesita proveedor de correo)
- [ ] Moderación automática de imágenes (hoy solo se publican recortes de prendas del escaneo; hará
  falta antes de permitir fotos propias)
- [x] Actividad y notificaciones push de solicitudes, seguidores, comentarios, me gusta, preguntas y
  respuestas, con preferencias por tipo (la entrega real necesita un proyecto de EAS y las credenciales
  de Apple y Firebase)
- [x] Páginas públicas en la web: `closeteca.com/u/<usuario>` con imagen OG

## Fase 3 — Compraventa

Oculta en la v1 (`FEATURES.marketplace` en `@closeteca/core`): se enciende cuando funcione de verdad.

- [x] Pantalla de mercado, ofertas y "te queda bien" según tu pasaporte de tallas (demo)
- [ ] Ofertas y contraofertas reales, chat, estado "reservada"
- [x] "¿Lo vendes?" para prendas sin usar en 6 meses: la revisión del armario las pasa una a una
  (me la quedo, guardar de temporada, venderla, donarla o regalarla) y el anuncio sale escrito para
  Vinted o Wallapop, con precio orientativo; lo que sale del armario queda en un historial. Vender
  dentro de Closeteca llega con el mercado
- [ ] Pagos con Stripe Connect (fondos retenidos hasta la entrega), envíos, valoraciones
- [ ] KYC de vendedores y reporting DAC7

## Fase 4 — Negocio y lanzamiento

- [ ] Suscripciones Pro con RevenueCat (paywall, prueba gratuita de 7 días)
- [x] Límites del plan gratis aplicados en servidor (150 prendas, 10 escaneos/mes, 3 looks IA/día)
- [ ] Analítica de producto (PostHog) y errores (Sentry)
- [ ] Builds con EAS, TestFlight y pruebas internas de Google Play
- [x] Ficha de tienda en los seis idiomas (App Store y Google Play) y capturas de Android
- [ ] Capturas de iPhone y vídeo de la tienda
- [x] Borrado de cuenta desde la app (fotos y datos), como piden App Store y Google Play
- [x] Política de privacidad, condiciones de uso y página de borrado de cuenta en la web; aceptar las condiciones al crear la cuenta
- [x] Exportación de tus datos (RGPD): "Descargar mis datos" en el perfil, un JSON con enlaces a tus fotos

## Fase 5 — Más allá

- [ ] Prueba virtual de outfits sobre tu foto (Pro+)
- [x] Maleta de viaje: outfits para cada día con el tiempo del destino (previsión o, a más de 16 días,
  el del año pasado), lista de equipaje que se marca y días bloqueados en el planificador
- [x] Maleta compartida entre dispositivos: el viaje se sincroniza con la cuenta y lo que marcas en
  un móvil aparece marcado en los demás
- [x] Closet Wrapped anual: tu año en tarjetas que se comparten como imagen (prenda del año, mejor
  compra, color, racha, outfit de cabecera, estilo, cuánto usaste el armario y lo que no te pusiste)
- [x] Diario de outfits: calendario de lo que te pusiste cada día; los días pasados se apuntan, se
  cambian o se borran (también «Llevé lo planificado»)
- [x] «¿Me lo compro?»: una prenda que aún no tienes (descrita o de un enlace de tienda) frente a tu
  armario: con cuánto combina, si ya tienes algo igual, si llena un hueco y el coste por uso estimado
- [ ] Armarios familiares (plan familia)
- [x] Cómo se lava cada prenda (lavadora y temperatura, a mano o tintorería, secadora), deducido
  del tejido si no se rellena, y el cesto repartido en coladas: blancos, oscuros, colores, a mano,
  tintorería y aparte, cada una a la temperatura más baja de sus prendas y con lo que se tiende
- [x] Estadísticas: cuánto del armario te pones (30 días, 3 meses, 12 meses o siempre), las prendas
  que suman el 80 % de lo que te pones, por tipo, colores que tienes frente a los que te pones,
  marcas, gasto de los últimos 12 meses, coste por uso y lo que ya no te pones. Es una ventaja de
  Pro en VISION: hoy está abierta a todos; se cerrará con el paywall de RevenueCat
- [x] Importación desde correos de confirmación de pedidos: pegas o compartes el texto y entra cada
  prenda con su talla, su precio, la tienda y la fecha (sin IA en el modo demo); antes de enviarlo se
  quitan tu nombre, tu dirección, tu correo, tu teléfono y tu tarjeta
- [x] Más idiomas en la app: francés, italiano, alemán y portugués (de Portugal), también en el
  escaneo, las notificaciones, el correo del código y los enlaces de tienda
- [x] La landing en francés, italiano, alemán y portugués
- [x] El armario de ejemplo (tus prendas, los amigos y el escaneo de demo) en el idioma de la app
