# 🧭 Rumbo Común

**Viven lejos. Viajan juntos.** Una app para organizar viajes en grupo cuando cada persona sale de una provincia distinta de Argentina: compara los vuelos de cada uno hasta el destino, encuentra las fechas que le convienen a todo el grupo y deja el pasaje a un clic.

Sirve tanto para viajes de trabajo (kickoffs, capacitaciones, visitas a clientes) como para escapadas con amigos o familia.

---

## Qué hace

| Pestaña | Para qué sirve |
|---|---|
| **Grupo** | Mapa con la ruta de cada persona hasta el destino. Cada uno se suma desde el link compartido con su nombre, su ciudad de origen y, si quiere, un presupuesto máximo. |
| **Fechas** | Cruza los precios de cada ruta día por día y ordena **todas** las combinaciones posibles (llegada y regreso) por costo total del grupo. Tiene en cuenta los días que cada uno no puede, los presupuestos, los feriados nacionales y la flexibilidad en noches. Incluye un mapa de calor de precios por persona y votación de fechas. |
| **Vuelos** | Para las fechas elegidas busca la ida y la vuelta de cada persona. Tiene un **optimizador de sincronía** (más barato / equilibrado / llegar juntos) que elige un vuelo por persona para que lleguen y salgan a horarios parecidos, y una línea de tiempo que muestra cuánta diferencia hay entre las llegadas. Si es un viaje de trabajo, marca los vuelos que llegan después del horario límite (por ejemplo, de una reunión). |
| **Pasajes** | Lleva la cuenta de quién ya compró, guarda los códigos de reserva y ofrece links con la búsqueda ya cargada en la aerolínea oficial (Aerolíneas Argentinas, Flybondi, JetSMART), Google Flights, Skyscanner, Kayak, Aviasales y Despegar. Con SerpApi también muestra los vendedores del vuelo exacto. Genera un resumen para WhatsApp y un archivo `.ics` para el calendario. |
| **Gastos y más** | Gastos compartidos (cabaña, auto, comidas), con el cálculo de transferencias mínimas para saldar cuentas. También tiene un checklist del viaje y los ajustes del viaje. |

Todo se sincroniza **en vivo** entre quienes tienen el link abierto. No hace falta crear cuenta.

---

## Datos: de dónde salen y por qué

Investigamos las opciones para obtener vuelos reales de cabotaje argentino. Este fue el resultado:

| Fuente | Tipo de dato | Cobertura en Argentina | Costo | Rol en la app |
|---|---|---|---|---|
| **[SerpApi · Google Flights API](https://serpapi.com/google-flights-api)** | Tiempo real (lo mismo que ves en Google Flights) | Aerolíneas Argentinas, Flybondi, JetSMART y Andes | Gratis 250 búsquedas/mes, después pago | **Fuente principal** para buscar vuelos y vendedores |
| **[Travelpayouts · Aviasales Data API](https://support.travelpayouts.com/hc/en-us/articles/203956163)** | Precios reales que encontraron los usuarios en los últimos 2 a 7 días (caché) | Buena en rutas troncales | Gratis (programa de afiliados) | **Calendario de precios**: una sola llamada trae un mes entero. También sirve de respaldo para la búsqueda. |
| **[Duffel](https://duffel.com/flights/airlines/aerol%C3%ADneas-argentinas)** | Tiempo real vía GDS/NDC, permite reservar | Aerolíneas Argentinas (vía Travelport) y LATAM. Las low cost pueden no estar. | Pago por reserva | Respaldo en tiempo real. Si en el futuro se quiere emitir pasajes desde la app, es el camino. |
| ~~Amadeus Self-Service~~ | — | — | — | **Cerrado el 17/07/2026** ([PhocusWire](https://www.phocuswire.com/amadeus-shut-down-self-service-apis-portal-developers)). Ahora sólo existe Amadeus Enterprise, con contrato comercial. |
| ~~Kiwi Tequila~~ | — | — | — | Cerró las altas de nuevos usuarios. |
| Scraping directo de aerolíneas | — | — | — | **Descartado.** Los sitios de Aerolíneas, Flybondi y JetSMART usan APIs internas con tokens, anti-bot y términos que prohíben la extracción automatizada. Es frágil, se rompe con cada cambio del sitio y expone a bloqueos legales. Google Flights (vía SerpApi) ya agrega a esas tres aerolíneas de forma confiable. |

Datos complementarios:

- **Feriados nacionales**: [ArgentinaDatos](https://argentinadatos.com/) (replica el calendario oficial). Si no responde, se usan los feriados inamovibles fijados por ley.
- **Dólar tarjeta** (para convertir las ofertas de Duffel cotizadas en USD): [DolarApi](https://dolarapi.com/).

**Prioridad automática:** SerpApi → Duffel → Travelpayouts → modo demo. Cada precio en la app lleva una etiqueta con su fuente (*Google Flights · en vivo*, *Aviasales · precio reciente*, *Estimado (demo)*).

**Combinación recomendada (gratis):** SerpApi más Travelpayouts. Travelpayouts arma el calendario de fechas sin gastar cuota y SerpApi da los vuelos exactos y en vivo de las fechas elegidas. Todas las respuestas se cachean (45 min por defecto, configurable) para cuidar la cuota.

### Modo demo

Si no hay ninguna clave configurada, la app funciona igual. Usa rutas plausibles (escalas vía Aeroparque, aerolíneas que realmente operan cabotaje) con **precios estimados**, y lo avisa con un cartel bien visible. Los links de compra son reales en cualquier modo.

---

## Asistente con IA

En el inicio hay un cuadro **"Contale a la IA tu viaje"**: se escribe o se dicta con el micrófono (el celular pasa la voz a texto; el audio no se envía) algo como *"Tengo 3 días libres en diciembre, salgo de Córdoba y no sé a dónde ir"*.

1. **Claude** (`claude-opus-5-5`, con salida estructurada) interpreta el pedido: origen, destino o ideas de destino, período, días libres, duración.
2. `shared/planner.ts` arma las ventanas que más días de viaje dan **combinando los días libres con fines de semana y feriados**.
3. Se estiman los precios de todas y se **confirman con búsquedas reales las 3 mejores** (6 búsquedas por consulta con una persona).
4. Cada opción tiene **"Armar este viaje"**, que crea el viaje con esas fechas y el origen ya cargado.

Necesita `ANTHROPIC_API_KEY`. Cada consulta cuesta unos pocos centavos de dólar en la API de Anthropic, y hay un límite de 15 consultas por hora por persona.

## Cómo usarla

Requisitos: Node 20 o superior.

```bash
npm install
cp .env.example .env      # y completá al menos una clave (opcional)
npm run dev               # API en :8787 y web en http://localhost:5173
```

Producción (un solo proceso que sirve la API y el frontend compilado):

```bash
npm run build
npm start                 # http://localhost:8787
```

Se puede desplegar tal cual en Render, Railway, Fly.io o un VPS. Los viajes se guardan en `data/trips.json`. Para un uso más intensivo conviene reemplazar `server/store.ts` por SQLite o Postgres; la interfaz es mínima.

### Publicarla gratis (se puede hacer todo desde el celular)

1. Entrá a **render.com** y creá una cuenta con tu GitHub.
2. **New → Blueprint** y elegí el repositorio `Organizador-viajes`. Render lee `render.yaml` y arma todo solo.
3. Cuando te pida las variables, completá las que tengas (podés dejarlas vacías y arranca en modo demo). Tocá **Apply**.
4. A los pocos minutos te da un link del estilo `https://rumbo-comun.onrender.com`. Ese es el link para compartir con el grupo.

En el plan gratis de Render el servidor "se duerme" tras 15 minutos sin uso (la primera visita tarda unos 30 segundos) y **el disco se borra al reiniciar**. Para que no se pierdan los viajes, usá **Supabase** (gratis):

1. En Supabase, creá un proyecto (región *West US (Oregon)*, la misma que Render).
2. **SQL Editor → New query**: pegá el contenido de `supabase/schema.sql` y tocá **Run**.
3. Copiá el **Project URL** y la **clave secreta** (*Project Settings → API Keys*, `sb_secret_...`).
4. En Render → *Environment*: `SUPABASE_URL` y `SUPABASE_SECRET_KEY`. Guardá.
5. Verificá en `https://<tu-app>.onrender.com/api/health`: tiene que decir `"kind":"supabase","ok":true`.

Además, cada celular guarda una copia del viaje y, si el servidor no lo tiene, lo restaura solo.

### Vista previa sin servidor

`npm run build:preview` genera `dist-preview/rumbo-comun.html`: una sola página que funciona sin servidor, con precios estimados y los viajes guardados en el navegador. Sirve para mostrar la app sin instalar nada.

### Cómo conseguir las claves

1. **SerpApi**: creá una cuenta en serpapi.com y copiá la API key en *Manage API Key*.
2. **Travelpayouts**: registrate en travelpayouts.com, sumate al programa *Aviasales* y copiá el token en *Profile → API token*. El `marker` (opcional) te da comisión por los links.
3. **Duffel**: creá una cuenta en app.duffel.com. Para probar alcanza el token de *test*.

### Tests

```bash
npm test        # motor de fechas, optimizador, división de gastos, links, proveedores
npm run typecheck
```

---

## Arquitectura

```
shared/      Lógica pura compartida entre el servidor y el navegador
  airports.ts   38 aeropuertos comerciales argentinos por provincia
  matching.ts   motor de combinaciones de fechas y división de gastos
  sync.ts       optimizador "llegar juntos"
  links.ts      deep links de compra (aerolíneas, metabuscadores, agencias)
  actions.ts    acciones atómicas sobre un viaje (colaboración sin conflictos)
server/      Express: proxy de las APIs (las claves nunca llegan al navegador), caché, SSE en vivo
  providers/    serpapi · travelpayouts · duffel · demo
src/         React + Tailwind + Leaflet
```

## Ideas para seguir

- Sumar micros de larga distancia (por ejemplo, vía Plataforma 10) como alternativa al avión.
- Alojamiento compartido (Booking o Airbnb) cerca del punto de encuentro.
- Alertas por email o WhatsApp cuando baja el precio de una ruta del grupo.
- Reserva y emisión dentro de la app con Duffel.
- Extender a vuelos internacionales y a países limítrofes.
