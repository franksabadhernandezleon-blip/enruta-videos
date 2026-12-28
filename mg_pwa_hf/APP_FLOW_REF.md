# APP_FLOW_REF — Análisis Real de ENRUTA PWA y Estrategia de Reel TikTok (30s)

> **Propósito:** Referencia estratégica y creativa extraída directamente del código de la PWA real (`ref_enruta_pwa/web/src/`, solo lectura) para evolucionar `mg_pwa_hf/` de láminas estáticas (`v1`) a un reel vertical (1080×1920, 30 fps) que retenga y convierta motorizados/repartidores.
> **Nota de seguridad:** Sin credenciales, tokens, claves ni variables `.env`.

---

## 1. Análisis Profundo para el Motorizado / Repartidor (Basado en el Código Real)

### 1.1 Dolores reales del día a día que resuelve ENRUTA (`/repartidor`)

1. **Adiós carreras a ciegas ("No sé dónde recojo ni cuánto pagan hasta llegar"):**
   - En la pestaña **`Radar`** (`CourierPage.jsx`), cada tarjeta (`Carrera disponible`, `Taxi disponible`, `Pedido disponible`) muestra **antes de aceptar**:
     - Mapa previo (`OrderPreviewMap`) con puntos reales.
     - **`Recoger en`** y **`Entregar en`** explícitos.
     - **`Distancia`** y **`Ganancia`** visible antes de tomar el servicio.
     - Al aceptar, exclusividad inmediata (*"Al aceptar uno, lo tomas en exclusiva"*).
2. **Tarifa injusta o cliente que ofrece poco:**
   - En mototaxi/taxi se compara **`Tarifa del sistema`** vs **`Oferta del cliente (Elegir tu precio)`** con indicador visual (`▲ Por encima`, `▼ Por debajo`, `Igual`).
   - El motorizado puede **`Aceptar pedido`** o pulsar **`Contraofertar`** con presets rápidos en USD (`+$0.50`, `+$1.00`, `+$2.00`) y nota corta opcional (`"ej. estoy a 2 min"`).
3. **Miedo a perder plata si sube el BCV después de entregar:**
   - En la pestaña **`Billetera`** (*"Billetera virtual"*), el sistema aplica tasa BCV congelada por pedido (*`Monto congelado`*):
     > *"Cada entrega se acredita en Bs fijados a la tasa BCV del pedido; el saldo a favor no cambia aunque la tasa suba o baje después."*
   - En pedidos digitales: *"En pedidos digitales no consumís crédito ENRUTA; sumás tu ganancia neta a favor."*
4. **Tiempos muertos esperando en una sola esquina o haciendo una sola cosa:**
   - Un mismo perfil (`mototaxi_repartidor` / `motorizado` / `repartidor`) combina **viajes de mototaxi + entregas de delivery** en un solo **`Radar`**.
   - Incluye **`Mapa de demanda`** (`CourierDemandMap.jsx`): mapa hexagonal de 0.65 km actualizado cada 30s con niveles **`Baja`** (`#0F766E`), **`Media`** (`#FBBF24`), **`Alta`** (`#EA580C`) y **`Muy alta`** (`#E05A47`).
   - En delivery muestra estado del comercio en vivo (`👨‍🍳 Tienda empacando pedido` / `📦 Pedido listo en tienda para retiro`) para no perder minutos esperando gratis.
5. **Desconfianza en la calle y cobros complicados:**
   - Insignia **`Verificado`** (KYC con cédula del cliente) en tarjetas de solicitud.
   - Botones flotantes **`📞 911`** y **`SOS ENRUTA`** + contacto directo por **WhatsApp / Llamar** con el cliente.
   - Protocolo de entrega segura: **PIN de retiro** de 4 dígitos en tienda, **PIN de entrega** / **Protocolo ENRUTA Seguro** (`Frase Clave`) y **foto de respaldo** en entregas sin contacto.
   - Liquidaciones configurables en **`Mis datos de cobro (Liquidaciones Enruta)`** (`CourierPayoutDetails.jsx`): **`Pago móvil`**, **`Transferencia bancaria`** o **`Binance Pay`**.

---

### 1.2 Flujos, Etiquetas y Estados Reales de la PWA (Sin Tiendas ni APK)

| Área / Pantalla | Etiquetas Reales en UI | Estados y Señales Visuales | Qué Entiende el Motorizado en 2 Segundos |
| :--- | :--- | :--- | :--- |
| **Instalación PWA** (`PwaInstallBanner.jsx`, `CourierPage.jsx`) | `Instala ENRUTA` · `Accede más rápido desde tu inicio` · `Descargar app` · `Activar notificaciones` | Fondo `#0F2D37`, ícono descarga **`#FBBF24`**, botón **`#E05A47`** | Se instala directo desde el navegador como app en la pantalla de inicio, sin Play Store ni archivos APK sueltos. |
| **Disponibilidad** (`CourierPage.jsx`) | `🟢 Activo · recibiendo viajes y pedidos` / `🔴 Inactivo · no recibirás viajes ni pedidos` · `Pausar` / `Activar` | Switch de turno libre + recordatorio Android: `Batería → Sin restricciones` + `📍 Zona detectada por GPS` | Tú decides cuándo conectarte y tu zona se detecta sola. |
| **Radar** (`CourierPage.jsx`) | `Radar (N)` · `Mi ruta` · `Mapa de demanda` · `Billetera` · `Carrera disponible` · `Pedido disponible` · `Aceptar pedido` · `Contraofertar` | Tarjeta con cliente `Verificado`, ruta/distancia/ganancia, presets `+$0.50` / `+$1.00` / `+$2.00` | Ves todo antes de aceptar; si el precio es bajo, contraofertas en 1 toque. |
| **Ruta Activa** (`CourierActiveRouteMap.jsx`) | `Llegué` · `Comenzar viaje` · `Completar` · `Llegué al local` · `Llegué al punto de entrega` · `SOS` | **Ámbar `#FBBF24`** (con texto oscuro `#0F2D37`) para acción activa pendiente (`Llegué`, `Comenzar viaje`, ETA/min pre-inicio) y **Terracota `#E05A47`** para `Completar` / en curso | Flujo guiado imposible de perder, con navegación externa, llamada y `SOS` en pantalla. |
| **Billetera y Retiro** (`CourierPage.jsx`, `CourierPayoutDetails.jsx`) | `Saldo disponible para cobrar` · `Ganado` · `Liquidado` · `Mis datos de cobro` · `Solicitar pago` · `🏆 Bonos y Retos` | Comisión por defecto visible (`Viajes: recibes 90%` / com. `10%`), Bs congelados a tasa BCV + `Ref. $USD`, metas con bono en USD | Sabes exactamente cuánto ganaste y cómo lo cobras (`Pago móvil`, `Transferencia`, `Binance Pay`). |
| **Postulación** (`AccountPage.jsx`) | `Trabaja con Nosotros` · `Moto 🏍️` · `Modelo y Placa` · `Foto de tu Cédula (Frente)` · `Foto de tu Vehículo` · `Enviar Solicitud` | Código de solicitud de 6 caracteres + envío directo al **WhatsApp de soporte** | Registro real y verificado, con revisión humana rápida por WhatsApp. |

**Paleta real observada en `enruta-v1.01` y adaptada a marca ENRUTA:**
- Base oscura / petróleo: `#0B1F2A` y superficies `#0F2D37`
- Acento primario / acción cierre: Terracota `#E04F26` / `#E05A47`
- **Acento activo / radar / alerta positiva:** Ámbar **`#FBBF24`** (con texto `#0F2D37` cuando es botón o badge sólido)
- Texto principal: `#FFFFFF` / `#F4F6F5`

---

### 1.3 Objeciones Comunes del Motorizado y Respuestas Reales del Código

| Objeción del Motorizado | Respuesta Factual Verificada en `enruta-v1.01` |
| :--- | :--- |
| **"¿No está en Play Store? ¿Es un APK raro que me mete virus?"** | No es un APK descargado por fuera: es una **PWA oficial** que abres desde el enlace web y agregas directo a tu inicio con **`Instala ENRUTA` / `Descargar app`** + **`Activar notificaciones`**. |
| **"Seguro me mandan lejos por $1 y ni sé a dónde voy"** | En **`Radar`** ves **`Recoger en`**, **`Entregar en`**, **`Distancia`**, mapa previo y **`Ganancia`** antes de tocar **`Aceptar pedido`**. En viajes puedes **`Contraofertar`** (`+$0.50`, `+$1.00`, `+$2.00`). |
| **"¿Cuánto me quitan de comisión y cómo cobro?"** | La billetera muestra el desglose transparente (en viajes recibes **90%**, comisión configurable 10%). Retiras desde **`Solicitar pago`** hacia tu **`Pago móvil`**, **`Transferencia bancaria`** o **`Binance Pay`**. |
| **"Me pagan en bolívares y al día siguiente el BCV me los devalúa"** | Cada servicio acredita en Bs con **`Monto congelado`** a la tasa BCV del momento del pedido; además tienes **`🏆 Bonos y Retos`** acreditados en USD al cumplir metas. |
| **"¿Y si acepto y luego no puedo ir, me multan?"** | El modal de cancelación aclara: *"No te cobraremos dinero, pero sí afecta tu reputación."* |
| **"¿Y si me quedo sin señal o es muy difícil registrarse?"** | Tiene cola offline (`offline-bar`) para sincronizar acciones y el registro (**`Trabaja con Nosotros`**) solo pide cédula, modelo/placa de moto, datos de cobro, foto de cédula y foto de moto, con código enviado directo a WhatsApp de soporte. |

---

## 2. Diagnóstico Honesto del Video Actual (`v1` en `mg_pwa_hf/`)

Al revisar `mg_pwa_hf/index.html`, `compositions/s1_hook.html`–`s5_cta.html` y `captions.html`:

1. **Se siente como láminas estáticas (presentación PowerPoint):**
   - Cada escena dura entre **4.92 s y 7.24 s** (`s1`: 4.92s, `s2`: 6.82s, `s3`: 6.06s, `s4`: 7.24s, `s5`: 5.16s).
   - En `s2_direct.html`, `s3_control.html` y `s4_pwa.html` los elementos entran una sola vez con `fromTo` (`0.35s–0.55s`) y luego **quedan 3 a 5 segundos completamente congelados** esperando el siguiente corte. En TikTok, un cuadro quieto >1.5s dispara el swipe.
2. **Promete beneficios genéricos sin mostrar "la prueba" de la app:**
   - Dice *"SOLICITUDES DIRECTAS"*, *"RUTA Y TARIFA SIEMPRE CLARAS"*, *"3 PASOS RÁPIDOS"*, pero no enseña **cómo se ve realmente una tarjeta de Radar**, el botón **`Contraofertar`**, el indicador **`#FBBF24`** de estado activo (`🟢 Activo` / `Llegué`), ni el **`Pago móvil` / tasa BCV congelada**. Para un motorizado escéptico, palabras grandes sin interfaz suenan a otra promesa más.
3. **Duplicación parcial entre tarjeta y subtítulo:**
   - En `s4_pwa.html` las 3 tarjetas repiten casi literal la frase del subtítulo (*"ve al enlace que te dejé en la descripción / instala Enruta desde la web / regístrate y activa tu cuenta"*). El texto en pantalla debe **reforzar con micro-UI o cifras/botones**, no transcribir el audio.
4. **Falta el acento ámbar `#FBBF24`:**
   - `v1` usa solo `#0B1F2A` + `#E04F26` + `#FFFFFF`. Le falta el **`#FBBF24`** que en la PWA real marca estados activos (`Llegué`, `Comenzar viaje`, badge de descarga, demanda `Media`), y que visualmente rompe la monotonía y guía el ojo hacia la acción.
5. **Qué SÍ conservar de `v1`:**
   - La zona segura de subtítulos en `captions.html` (`bottom: 340px`) libera perfectamente los controles inferiores de TikTok (descripción, audio y barra).
   - El estilo limpio sin cajas blancas gigantes alrededor de `enruta_icon.png`, la base `#0B1F2A` y la sincronización exacta por SRT (`clean.srt`).

---

## 3. Tres Ángulos Posibles para el Reel de 30s (Motorizados)

### Ángulo A — *"Cero Carreras a Ciegas + Tú Negocias"* (Control de Ruta y Contraoferta) **[RECOMENDADO]**
- **Gancho (0–3s):** *"¿Aceptarías una carrera sin saber a dónde vas ni cuánto pagan? Eso se acabó."*
- **Promesa central:** En ENRUTA ves **origen, destino, km y ganancia en el Radar** antes de aceptar, y si el pasajero ofrece poco, pulsas **`Contraofertar`** (`+$0.50`, `+$1.00`, `+$2.00`) o combinas **mototaxi + delivery** sin perder tiempo en una esquina.
- **Por qué gana:** Ataca el #1 dolor emocional y económico del motorizado en Venezuela (aceptar viajes a ciegas o mal pagados) mostrando funciones concretas que **no tienen las apps tradicionales** (tarifa + contraoferta + doble fuente de ingresos + cobro claro con BCV congelado y Pago Móvil). Además combate de frente la objeción *"¿por qué no está en Play Store?"* mostrando el flujo real de PWA en 1 toque.

### Ángulo B — *"Tu Plata Protegida (BCV Congelado + Pago Móvil / Binance)"*
- **Gancho:** *"¿Haces carreras todo el día y al final no te cuadran las cuentas?"*
- **Promesa central:** Enfoque 100% financiero en la **`Billetera`**: recibes 90% en viajes, tasa BCV congelada en cada servicio, cero descuento de crédito en pedidos digitales, **`🏆 Bonos y Retos`** en USD y retiro directo por Pago Móvil o Binance Pay.
- **Limitación:** Aunque es potente para retención, un video puramente de billetera/porcentajes se siente más frío en los primeros 3 segundos que ver entrar una solicitud real en el radar con ruta y contraoferta.

### Ángulo C — *"Dos Ingresos en una Sola Web-App (Sin Play Store)"*
- **Gancho:** *"¿Para qué esperar horas por un pasajero si tu moto también puede hacer delivery?"*
- **Promesa central:** Explica que con un solo perfil **`🟢 Activo`** alternas **`Carrera disponible`** y **`Pedido disponible`**, usando el **`Mapa de demanda`** por zonas y sin descargar APK pesados.
- **Limitación:** Es un excelente argumento de apoyo, pero funciona mejor como **escena 2/3 dentro del Ángulo A** que como único eje de 30 segundos.

### Decisión recomendada: **Ángulo A ("Cero carreras a ciegas + Doble ingreso + Cobra claro en PWA")**
Integra el gancho más visceral del Ángulo A con lo mejor del C (mototaxi + delivery + mapa de demanda) y el cierre de confianza del B (BCV congelado + Pago Móvil + instalación PWA directa desde el enlace de la bio).

---

## 4. Estructura Escena por Escena (`0–30 s`) — Propuesta v2 para `mg_pwa_hf/`

> **Reglas de diseño:**
> - Resolución `1080×1920`, `30 fps`, duración `~30.0s` (+`0.15s` de respiro final sobre el audio).
> - **Sin duplicar la voz:** lo hablado va en `edge-tts` (`es-VE-SebastianNeural`) y `clean.srt` (máx. 2 líneas cortas, `bottom: 340px`); lo visual muestra **UI simulada animada de ENRUTA PWA**, micro-etiquetas reales y acentos dinámicos (`#0B1F2A`, `#0F2D37`, `#E04F26`, **`#FBBF24`**).
> - **Ritmo visual:** ningún cuadro estático >1.2s; cada escena tiene micro-movimientos continuos (pan de ruta SVG, pulso ámbar en estado `🟢 Activo`, tap simulado en `Contraofertar`, contador animado de saldo, transición con corte rápido o slide).

| Tiempo | Escena | Locución (`edge-tts` natural) | Texto / UI en Pantalla (No duplica audio · Zona segura) | Micro-etiquetas Reales (`enruta-v1.01`) | Movimiento y Ritmo Visual |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **0.0–3.8 s** | **S1 · Hook de Choque** | *"¿Todavía agarras carreras a ciegas esperando en una esquina?"* | **Centro superior (y: 260–1150):** Logo ENRUTA sin caja blanca + tarjeta oscura simulando pregunta bloqueada `¿Origen? ¿Tarifa? ???` que se rompe/desliza y revela el switch verde/ámbar: `🟢 Activo · recibiendo viajes y pedidos`. | `🟢 Activo · recibiendo viajes y pedidos` · `Radar` | **0.0–1.5s:** Shake sutil en tarjeta ciega `???` + zoom in rápido del isotipo. **1.6–3.8s:** Barrido diagonal `#E04F26` + pulso ámbar `#FBBF24` al activarse el switch. |
| **3.8–10.5 s** | **S2 · Radar Transparente (Mototaxi + Delivery)** | *"En ENRUTA ves el mapa, la distancia y lo que vas a ganar antes de aceptar, tanto en mototaxi como en delivery."* | **Mockup animado de 2 tarjetas deslizantes del `Radar`:**<br>1) Mini-mapa SVG con pin origen→destino (`Recoger en` / `Entregar en` · `3.4 km`).<br>2) Badge cliente `Verificado` + chip `Pedido disponible` / `Carrera disponible`.<br>3) Tab switcher arriba: `Radar (4)` · `Mi ruta` · `Mapa de demanda`. | `Radar (4)` · `Recoger en` · `Entregar en` · `Verificado` · `Carrera disponible` · `Pedido disponible` | Cambio de enfoque entre tarjeta Mototaxi (0–3.5s) y tarjeta Delivery con badge `📦 Pedido listo` (3.5–6.7s). Línea de ruta SVG animándose en `#FBBF24` con cursor/moto recorriéndola. |
| **10.5–17.2 s** | **S3 · Tu Precio y Tu Turno (`Contraofertar`)** | *"¿La oferta está baja? Contraofertas en un toque. Tú decides cuándo conectarte y qué rutas tomas."* | **Primer plano UI de negociación:**<br>Comparativa `Tarifa del sistema` vs `Oferta del cliente ▼ Por debajo`.<br>Botón destacado en ámbar `#FBBF24` / terracota: `Contraofertar` con 3 pills que se iluminan en secuencia: `+$0.50` · `+$1.00` · `+$2.00` → cambia a `Aceptar pedido`. | `Tarifa del sistema` · `Oferta del cliente` · `▼ Por debajo` · `Contraofertar` · `+$0.50` `+$1.00` `+$2.00` · `Pausar / Activar` | Efecto "tap" animado (escala `0.94 → 1.04`) sobre `Contraofertar` y selección secuencial en `+$1.00` cada 0.5s. Fondo con hexágonos sutiles del `Mapa de demanda` (`#0F766E`, `#FBBF24`, `#E05A47`). |
| **17.2–23.5 s** | **S4 · Billetera Clara + PWA Sin Tiendas** | *"Llevas tu billetera con tasa BCV fija por pedido, cobras por Pago Móvil y la instalas directo desde la web, sin tiendas ni archivos raros."* | **Split vertical rápido (2 beats de ~3s):**<br>**Beat 1 (17.2–20.3s):** Card `Billetera virtual` con `Monto congelado` (BCV fijo) + `Pago móvil` / `Binance Pay` + `🏆 Bonos y Retos`.<br>**Beat 2 (20.3–23.5s):** Banner `Instala ENRUTA` con ícono `#FBBF24` y botón `#E05A47` `Descargar app` + chip `PWA 100% WEB · SIN APK`. | `Billetera virtual` · `Monto congelado` · `Pago móvil` · `Binance Pay` · `🏆 Bonos y Retos` · `Instala ENRUTA` · `Descargar app` | **Beat 1:** Contador animado en Bs/$ + sello `BCV FIJO ✓` en `#FBBF24`. **Beat 2:** Slide lateral sustituye la card por el banner PWA y un mini-ícono ENRUTA cae en pantalla de inicio simulada (cero pausa muerta). |
| **23.5–30.0 s** | **S5 · Activación y Cierre CTA** | *"Entra ya al enlace de la bio, instala ENRUTA, sube tus datos y activa tu primera ruta. ¡Nos vemos en la calle!"* | **Bloque superior-centro limpio (encima de `bottom: 480px` para dejar aire a subtítulos y UI TikTok):**<br>Logo ENRUTA + 3 micro-pasos compactos:<br>`1. Link en la bio` → `2. Instala ENRUTA` → `3. Envía tu solicitud`.<br>Botón CTA en `#E04F26` / borde `#FBBF24`: **`ACTIVA TU PRIMERA RUTA`**<br>Pie de marca visible: **`TikTok: @enruta58 · ENLACE EN LA BIO`** | `Trabaja con Nosotros` · `Enviar Solicitud` · `Comenzar viaje` | Entrada escalonada rápida (`0.25s` entre pills), borde ámbar `#FBBF24` respirando en el CTA y flash final de logo hacia `00:00` para loop limpio. |

---

### Checklist de Compatibilidad Técnica (Antes de Editar `mg_pwa_hf/`)
- **Voz:** ~76 palabras en español venezolano directo (~28.5–29.5s con `es-VE-SebastianNeural`), respetando el margen `+0.15s` al final.
- **Subtítulos (`captions.html` + `clean.srt`):** Máximo 2 líneas cortas por bloque, centrados, `bottom: 340px` (fuera de la botonera inferior de TikTok y sin chocar con las tarjetas UI ubicadas entre `y: 130px` y `y: 1220px`).
- **Colores de marca verificados:** `#0B1F2A` (base), `#0F2D37` (tarjetas/banners), `#E04F26` / `#E05A47` (CTAs primarios y acento terracota), `#FBBF24` (estados activos, descarga PWA, radar/ruta en curso), `#FFFFFF` (tipografía).
- **Cero elementos prohibidos:** Sin logos de Google Play / App Store, sin mención positiva a APK, sin cajas blancas detrás de `enruta_icon.png`, sin líneas negras cruzando texto.
