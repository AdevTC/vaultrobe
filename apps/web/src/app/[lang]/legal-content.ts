import type { LegalDetails } from '@/lib/legal';

// The privacy policy, the terms of use and the account deletion page, in Spanish and English (the
// other languages show the English text until a lawyer reviews a translation). Written
// from what the code actually does (supabase/, apps/mobile): change them together. Drafts until a
// lawyer reviews them (LEGAL.draft).

export type Block = string | { list: string[] };

export interface LegalDoc {
  title: string;
  description: string;
  sections: Array<{ heading: string; blocks: Block[] }>;
}

export type LegalKind = 'privacy' | 'terms' | 'deleteAccount';

type Docs = Record<LegalKind, LegalDoc>;

function es(d: LegalDetails): Docs {
  const contact = `${d.owner}, NIF ${d.taxId}, ${d.address}. Correo: ${d.email}.`;
  return {
    privacy: {
      title: 'Política de privacidad',
      description: 'Qué datos trata Closeteca, para qué, con quién los comparte y cómo ejercer tus derechos.',
      sections: [
        { heading: 'Quién es el responsable', blocks: [`Closeteca lo ofrece ${contact}`] },
        {
          heading: 'Qué datos tratamos',
          blocks: [
            {
              list: [
                'Tu cuenta: el correo con el que entras y, si usas Apple o Google, el identificador que te dan (con Apple puede ser un correo anónimo). Tu nombre visible, tu nombre de usuario, tu ciudad si la pones, tu idioma y tus ajustes de privacidad y de notificaciones.',
                'Tu armario: las prendas (nombre, categoría, colores, marca, talla, precio, fecha, tienda y enlace de compra, notas, estado de la colada y, si ya no la tienes, cuándo salió del armario, por qué y, si la vendiste, por cuánto), el recorte de cada prenda, lo que te pones cada día, tus conjuntos, tu plan semanal, tu pasaporte de tallas y el viaje que prepares (destino, fechas, su tiempo y la maleta).',
                'Las fotos que escaneas: se suben a un almacenamiento privado, se analizan y se borran en cuanto termina el análisis, salga bien o mal. Solo guardamos el recorte de cada prenda, sin el fondo.',
                'Las prendas que importas desde el enlace de una tienda: nuestro servidor abre la página (la tienda ve esa visita, no la de tu móvil) y lee el nombre, la marca, el precio y la foto de la prenda. Algunas tiendas, como Zara, H&M o Mango, no dejan que la abra nuestro servidor. Con esas, tu móvil abre la página en segundo plano, como si tocaras el enlace (esa visita la ve la tienda desde tu móvil), sin guardar sus cookies, y nos envía solo lo que la tienda publica para los buscadores: nombre, marca, precio, descripción y enlaces a sus fotos. La foto se trata igual que las que escaneas. Guardamos la prenda como cualquier otra, con su recorte, la tienda y el enlace; la página, no.',
                'Las prendas que importas desde el correo de un pedido: pegas o compartes su texto y, antes de que salga de tu móvil, le quitamos tu nombre, tu dirección, tu correo, tu teléfono, tu tarjeta y los números largos (de pedido o de envío). Nuestro servidor envía el resto a Anthropic para sacar las prendas, con su talla y su precio, y no lo guarda. Guardamos las prendas como cualquier otra, con la tienda y la fecha del pedido.',
                'Tu actividad social: a quién sigues y quién te sigue, a quién bloqueas, tus me gusta, comentarios, preguntas y respuestas de "¿de dónde es?" y las denuncias que haces.',
                'Notificaciones: si las activas, el identificador de tu dispositivo para enviártelas.',
                'Ubicación: solo si das permiso y solo para la previsión del tiempo. Al servicio meteorológico le llega tu posición redondeada a unos 10 km. No la guardamos.',
                'Uso: cuántos escaneos, importaciones desde tiendas y sugerencias con IA usas, para aplicar los límites de tu plan.',
              ],
            },
            'No hay publicidad, no vendemos datos y, por ahora, no usamos herramientas de analítica. Si eso cambia, lo verás aquí antes.',
          ],
        },
        {
          heading: 'Para qué y con qué base legal',
          blocks: [
            {
              list: [
                'Prestarte el servicio (cuenta, armario, sincronización entre dispositivos, escaneo, sugerencias y la parte social): es el contrato que aceptas al registrarte.',
                'Enviarte notificaciones y usar tu ubicación: tu consentimiento, que puedes retirar cuando quieras en los ajustes de la app o del móvil.',
                'Mantener el servicio seguro y moderar el contenido (revisar denuncias, retirar contenido y suspender cuentas): nuestro interés legítimo y las normas de las tiendas de apps.',
                'Cumplir la ley y atender a las autoridades cuando lo exija.',
              ],
            },
          ],
        },
        {
          heading: 'Quién más trata tus datos',
          blocks: [
            'Estos proveedores trabajan por encargo nuestro y solo con lo necesario para su parte:',
            {
              list: [
                'Supabase: base de datos, cuentas y almacenamiento, en servidores de la Unión Europea (Fráncfort).',
                'Anthropic (Claude): analiza las fotos que escaneas, las páginas de tienda y los pedidos que importas y tus prendas para sugerirte conjuntos. Estados Unidos. Según sus condiciones comerciales, no entrena sus modelos con estos datos.',
                'fal.ai: separa cada prenda del fondo de la foto. Estados Unidos.',
                'Google (ML Kit, en Android): quita el fondo de la foto en tu propio móvil para la vista previa del escaneo; la foto no se envía a Google. Google Play services sí le envía datos de uso y rendimiento de la función, sin la imagen.',
                'Expo: hace llegar las notificaciones a tu móvil a través de Apple y Google. Estados Unidos.',
                'Netlify: aloja esta web. Estados Unidos.',
                'Open-Meteo: la previsión del tiempo; solo recibe la posición aproximada y, si preparas una maleta, el nombre del destino que buscas.',
                'Apple y Google, si entras con ellos.',
              ],
            },
            'Cuando los datos salen del Espacio Económico Europeo, se hace con las garantías del RGPD: el Marco de Privacidad de Datos UE-EE. UU. si el proveedor está adherido, o cláusulas contractuales tipo.',
          ],
        },
        {
          heading: 'Qué ven otras personas',
          blocks: [
            'Tu perfil es privado por defecto: solo lo ven quienes tú aceptas. Cada prenda tiene su visibilidad (solo yo, amigos o todo el mundo). Tus notas, tus precios y el estado de tu colada no se muestran nunca.',
            `Si haces público tu perfil, sus prendas públicas aparecen también en la web, en ${d.host}/u/<tu usuario>.`,
          ],
        },
        {
          heading: 'Cuánto tiempo',
          blocks: [
            {
              list: [
                'Mientras tengas la cuenta. Si la eliminas, se borran para siempre tu perfil, tu armario, tus recortes, tu historial y tu actividad social.',
                'Las fotos que escaneas y las páginas de tienda y los pedidos que importas no se guardan nunca.',
                'Una denuncia guarda una copia del contenido denunciado para poder revisarla. Esa copia y el registro de decisiones de moderación se conservan aunque se borre la cuenta, desvinculados del perfil, para atender reclamaciones y cumplir la ley.',
                'Las copias de seguridad del proveedor se renuevan en unos días.',
              ],
            },
          ],
        },
        {
          heading: 'Tus derechos',
          blocks: [
            'Puedes acceder a tus datos, corregirlos, borrarlos, llevártelos, oponerte a un tratamiento o pedir que lo limitemos, y retirar tu consentimiento cuando quieras.',
            {
              list: [
                'Casi todo lo puedes hacer desde la app: editar tus datos, cambiar tu privacidad y eliminar tu cuenta (perfil → Cuenta → Eliminar cuenta).',
                'Para llevártelos: perfil → Cuenta → Descargar mis datos. Es un archivo JSON con tu armario, tu historial y tu actividad, con enlaces a tus fotos que caducan a los 7 días.',
                `Para lo demás, escríbenos a ${d.email}. Te respondemos en un mes como máximo.`,
                'Si crees que no lo hemos hecho bien, puedes reclamar ante la Agencia Española de Protección de Datos (aepd.es).',
              ],
            },
          ],
        },
        { heading: 'Edad mínima', blocks: ['Para usar Closeteca tienes que tener al menos 16 años.'] },
        { heading: 'Cambios', blocks: ['Si cambiamos algo importante, te lo diremos en la app antes de que se aplique.'] },
      ],
    },
    terms: {
      title: 'Condiciones de uso',
      description: 'Las normas de Closeteca: tu cuenta, lo que publicas, la moderación, la IA y los planes.',
      sections: [
        { heading: 'Quiénes somos', blocks: [`Closeteca es una app para catalogar tu ropa, decidir qué ponerte y compartirlo con quien quieras. La ofrece ${contact} Al crear una cuenta aceptas estas condiciones y la política de privacidad.`] },
        {
          heading: 'Tu cuenta',
          blocks: [
            {
              list: [
                'Tienes que tener al menos 16 años.',
                'Usa datos ciertos y cuida el acceso a tu correo: quien entra en él puede entrar en tu cuenta.',
                'Puedes eliminar tu cuenta cuando quieras desde la app.',
              ],
            },
          ],
        },
        {
          heading: 'Lo que publicas',
          blocks: [
            'Lo que subes sigue siendo tuyo. Nos das permiso para guardarlo, procesarlo y mostrarlo a quien tú elijas, solo para prestarte el servicio. Ese permiso termina cuando lo borras, salvo las copias que conserva una denuncia.',
            'Sube solo fotos de ropa tuya o que tengas derecho a usar, y no subas fotos de otras personas sin su permiso.',
          ],
        },
        {
          heading: 'Tolerancia cero con el contenido ofensivo',
          blocks: [
            'No se permite publicar ni enviar:',
            {
              list: [
                'contenido sexual, violento, de odio o que acose, amenace o humille a alguien;',
                'spam, estafas o suplantaciones;',
                'contenido ilegal o que infrinja derechos de otros.',
              ],
            },
            'Puedes bloquear a cualquier persona y denunciar perfiles, prendas, preguntas y comentarios. Revisamos las denuncias en menos de 24 horas. Podemos retirar contenido y suspender o cerrar las cuentas que incumplan estas normas, sin aviso previo en los casos graves.',
          ],
        },
        {
          heading: 'La inteligencia artificial',
          blocks: ['Las descripciones, los recortes y las sugerencias de conjuntos los genera una IA y pueden tener errores. Revísalos: tú decides qué te pones.'],
        },
        {
          heading: 'Enlaces a tiendas',
          blocks: ['Los enlaces de compra llevan a tiendas de terceros, con sus propias condiciones. Algunos pueden ser de afiliado: si compras, podemos recibir una comisión, sin que te cueste más.'],
        },
        {
          heading: 'Planes y pagos',
          blocks: [
            'El plan gratis tiene límites (por ejemplo, de escaneos al mes y de sugerencias con IA al día). Cuando haya plan Pro, se contratará y se cancelará desde el App Store o Google Play, se renovará solo hasta que lo canceles y los reembolsos seguirán las normas de cada tienda.',
            'La compraventa entre personas aún no está disponible; cuando lo esté, tendrá sus propias condiciones.',
          ],
        },
        {
          heading: 'Disponibilidad y cambios',
          blocks: ['Trabajamos para que Closeteca funcione siempre, pero puede haber cortes y las funciones pueden cambiar. Si cambiamos estas condiciones de forma importante, te avisaremos en la app y tendrás que aceptarlas para seguir; si no estás de acuerdo, puedes eliminar tu cuenta.'],
        },
        {
          heading: 'Responsabilidad',
          blocks: ['No respondemos del contenido que publican otras personas ni de las tiendas externas. Nada de esto limita los derechos que te da la ley como consumidor.'],
        },
        {
          heading: 'Ley aplicable',
          blocks: ['Estas condiciones se rigen por la ley española. Si eres consumidor, puedes acudir a los tribunales de tu domicilio.'],
        },
        { heading: 'Contacto', blocks: [`Para cualquier duda: ${d.email}.`] },
      ],
    },
    deleteAccount: {
      title: 'Eliminar tu cuenta de Closeteca',
      description: 'Cómo eliminar tu cuenta de Closeteca y qué datos se borran.',
      sections: [
        {
          heading: 'Desde la app',
          blocks: [
            {
              list: [
                'Abre tu perfil.',
                'En "Cuenta", toca "Eliminar cuenta".',
                'Confirma con "Eliminar para siempre".',
              ],
            },
            'Se borra en ese momento.',
          ],
        },
        {
          heading: 'Sin acceso a la app',
          blocks: [`Escríbenos a ${d.email} desde el correo de tu cuenta con el asunto "Eliminar mi cuenta". La eliminamos en un mes como máximo y te avisamos cuando esté hecho.`],
        },
        {
          heading: 'Qué se borra',
          blocks: [
            'Todo, y para siempre: tu perfil, tu armario con los recortes de las prendas, tu historial, tus conjuntos y tu actividad social.',
            'Lo único que se conserva, desvinculado de tu perfil, es la copia del contenido de las denuncias y el registro de decisiones de moderación, para atender reclamaciones y cumplir la ley. Las copias de seguridad del proveedor se renuevan en unos días.',
          ],
        },
      ],
    },
  };
}

function en(d: LegalDetails): Docs {
  const contact = `${d.owner}, tax ID ${d.taxId}, ${d.address}. Email: ${d.email}.`;
  return {
    privacy: {
      title: 'Privacy policy',
      description: 'What data Closeteca uses, why, who it shares it with and how to exercise your rights.',
      sections: [
        { heading: 'Who is responsible', blocks: [`Closeteca is provided by ${contact}`] },
        {
          heading: 'What data we use',
          blocks: [
            {
              list: [
                'Your account: the email you sign in with and, if you use Apple or Google, the identifier they give us (Apple may give an anonymous email). Your display name, your username, your city if you add it, your language and your privacy and notification settings.',
                'Your closet: your garments (name, category, colours, brand, size, price, purchase date, shop and link, notes and laundry status and, if you no longer have one, when it left the closet, why and, if you sold it, for how much), the cut-out of each garment, what you wear each day, your outfits, your weekly plan, your size passport and the trip you pack for (destination, dates, its weather and the suitcase).',
                'The photos you scan: they are uploaded to private storage, analysed and deleted as soon as the analysis ends, whether it works or not. We only keep the cut-out of each garment, without the background.',
                'The garments you import from a shop link: our server opens the page (the shop sees that visit, not one from your phone) and reads the garment’s name, brand, price and photo. Some shops, such as Zara, H&M or Mango, don’t let our server open it. For those, your phone opens the page in the background, as if you tapped the link (the shop sees that visit from your phone), without keeping its cookies, and sends us only what the shop publishes for search engines: name, brand, price, description and links to its photos. The photo is handled like the ones you scan. We keep the garment like any other, with its cut-out, the shop and the link; not the page.',
                'The garments you import from an order email: you paste or share its text and, before it leaves your phone, we take out your name, address, email, phone, card and long numbers (order or tracking). Our server sends the rest to Anthropic to find the garments, with their size and price, and doesn’t keep it. We keep the garments like any other, with the shop and the order date.',
                'Your social activity: who you follow and who follows you, who you block, your likes, comments, "where is it from?" questions and answers, and the reports you make.',
                'Notifications: if you turn them on, your device identifier to send them.',
                'Location: only if you allow it, and only for the weather forecast. The weather service receives your position rounded to about 10 km. We don’t store it.',
                'Usage: how many scans, shop imports and AI suggestions you use, to apply your plan’s limits.',
              ],
            },
            'There is no advertising, we don’t sell data and, for now, we don’t use analytics tools. If that changes, you’ll see it here first.',
          ],
        },
        {
          heading: 'Why, and on what legal basis',
          blocks: [
            {
              list: [
                'To provide the service (account, closet, sync between devices, scanning, suggestions and the social features): the contract you accept when you sign up.',
                'To send you notifications and use your location: your consent, which you can withdraw at any time in the app or phone settings.',
                'To keep the service safe and moderate content (reviewing reports, removing content and suspending accounts): our legitimate interest and the app stores’ rules.',
                'To comply with the law and answer the authorities when it requires us to.',
              ],
            },
          ],
        },
        {
          heading: 'Who else processes your data',
          blocks: [
            'These providers work on our behalf, only with what their part needs:',
            {
              list: [
                'Supabase: database, accounts and storage, on servers in the European Union (Frankfurt).',
                'Anthropic (Claude): analyses the photos you scan, the shop pages and orders you import and your garments to suggest outfits. United States. Under its commercial terms, it doesn’t train its models on this data.',
                'fal.ai: separates each garment from the photo’s background. United States.',
                'Google (ML Kit, on Android): removes the photo’s background on your own phone for the scan preview; the photo isn’t sent to Google. Google Play services does send it usage and performance data about the feature, without the image.',
                'Expo: delivers notifications to your phone through Apple and Google. United States.',
                'Netlify: hosts this website. United States.',
                'Open-Meteo: the weather forecast; it only receives your approximate position and, if you pack for a trip, the name of the destination you search for.',
                'Apple and Google, if you sign in with them.',
              ],
            },
            'When data leaves the European Economic Area, it does so with the GDPR’s safeguards: the EU-US Data Privacy Framework where the provider has joined it, or standard contractual clauses.',
          ],
        },
        {
          heading: 'What other people see',
          blocks: [
            'Your profile is private by default: only people you approve see it. Each garment has its own visibility (only me, friends or everyone). Your notes, prices and laundry status are never shown.',
            `If you make your profile public, its public garments also appear on the web, at ${d.host}/u/<your username>.`,
          ],
        },
        {
          heading: 'How long',
          blocks: [
            {
              list: [
                'As long as you have an account. If you delete it, your profile, closet, cut-outs, history and social activity are deleted for good.',
                'The photos you scan and the shop pages and orders you import are never stored.',
                'A report keeps a copy of the reported content so it can be reviewed. That copy and the log of moderation decisions are kept after an account is deleted, unlinked from the profile, to handle claims and comply with the law.',
                'The provider’s backups roll over within a few days.',
              ],
            },
          ],
        },
        {
          heading: 'Your rights',
          blocks: [
            'You can access your data, correct it, delete it, take it with you, object to or ask us to restrict a use of it, and withdraw your consent at any time.',
            {
              list: [
                'You can do most of it in the app: edit your details, change your privacy and delete your account (profile → Account → Delete account).',
                'To take it with you: profile → Account → Download my data. It’s a JSON file with your closet, your history and your activity, with links to your pictures that expire after 7 days.',
                `For anything else, write to ${d.email}. We answer within a month at most.`,
                'If you think we got it wrong, you can complain to the Spanish Data Protection Agency (aepd.es) or the authority where you live.',
              ],
            },
          ],
        },
        { heading: 'Minimum age', blocks: ['You must be at least 16 to use Closeteca.'] },
        { heading: 'Changes', blocks: ['If we change anything important, we’ll tell you in the app before it applies.'] },
      ],
    },
    terms: {
      title: 'Terms of use',
      description: 'Closeteca’s rules: your account, what you post, moderation, AI and plans.',
      sections: [
        { heading: 'Who we are', blocks: [`Closeteca is an app to catalogue your clothes, decide what to wear and share it with whoever you like. It is provided by ${contact} By creating an account you accept these terms and the privacy policy.`] },
        {
          heading: 'Your account',
          blocks: [
            {
              list: [
                'You must be at least 16.',
                'Use true details and look after access to your email: whoever gets into it can get into your account.',
                'You can delete your account whenever you like from the app.',
              ],
            },
          ],
        },
        {
          heading: 'What you post',
          blocks: [
            'What you upload stays yours. You give us permission to store it, process it and show it to whoever you choose, only to provide the service. That permission ends when you delete it, except for the copies a report keeps.',
            'Only upload photos of clothes that are yours or that you have the right to use, and don’t upload photos of other people without their permission.',
          ],
        },
        {
          heading: 'Zero tolerance for objectionable content',
          blocks: [
            'You may not post or send:',
            {
              list: [
                'sexual or violent content, hate, or anything that harasses, threatens or humiliates someone;',
                'spam, scams or impersonation;',
                'illegal content or content that infringes other people’s rights.',
              ],
            },
            'You can block anyone and report profiles, garments, questions and comments. We review reports within 24 hours. We may remove content and suspend or close accounts that break these rules, without notice in serious cases.',
          ],
        },
        {
          heading: 'Artificial intelligence',
          blocks: ['Descriptions, cut-outs and outfit suggestions are generated by AI and can be wrong. Check them: you decide what you wear.'],
        },
        {
          heading: 'Links to shops',
          blocks: ['Shopping links lead to third-party shops with their own terms. Some may be affiliate links: if you buy, we may earn a commission at no extra cost to you.'],
        },
        {
          heading: 'Plans and payments',
          blocks: [
            'The free plan has limits (for example on scans per month and AI suggestions per day). When there is a Pro plan, you will subscribe and cancel through the App Store or Google Play; it renews until you cancel it, and refunds follow each store’s rules.',
            'Buying and selling between people is not available yet; when it is, it will have its own terms.',
          ],
        },
        {
          heading: 'Availability and changes',
          blocks: ['We work to keep Closeteca running, but there may be outages and features may change. If we change these terms in an important way, we’ll tell you in the app and you’ll need to accept them to carry on; if you don’t agree, you can delete your account.'],
        },
        {
          heading: 'Liability',
          blocks: ['We are not responsible for content other people post or for external shops. None of this limits the rights the law gives you as a consumer.'],
        },
        {
          heading: 'Governing law',
          blocks: ['These terms are governed by Spanish law. If you are a consumer, you can go to the courts where you live.'],
        },
        { heading: 'Contact', blocks: [`Any questions: ${d.email}.`] },
      ],
    },
    deleteAccount: {
      title: 'Delete your Closeteca account',
      description: 'How to delete your Closeteca account and what data is deleted.',
      sections: [
        {
          heading: 'In the app',
          blocks: [
            {
              list: [
                'Open your profile.',
                'Under "Account", tap "Delete account".',
                'Confirm with "Delete for good".',
              ],
            },
            'It is deleted straight away.',
          ],
        },
        {
          heading: 'Without access to the app',
          blocks: [`Write to ${d.email} from your account’s email with the subject "Delete my account". We delete it within a month at most and let you know when it’s done.`],
        },
        {
          heading: 'What is deleted',
          blocks: [
            'Everything, for good: your profile, your closet with the garment cut-outs, your history, your outfits and your social activity.',
            'The only thing kept, unlinked from your profile, is the copy of reported content and the log of moderation decisions, to handle claims and comply with the law. The provider’s backups roll over within a few days.',
          ],
        },
      ],
    },
  };
}

export function legalDoc(kind: LegalKind, lang: 'es' | 'en', details: LegalDetails): LegalDoc {
  return (lang === 'es' ? es : en)(details)[kind];
}
