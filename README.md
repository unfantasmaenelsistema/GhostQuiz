<div align="center">
  <a href="https://www.unfantasmaenelsistema.com/">
    <img src="./public/logo.png" alt="Logo de Un Fantasma en el Sistema" width="96" />
  </a>

# GhostQuiz

**[▶ Abrir GhostQuiz](https://unfantasmaenelsistema.github.io/GhostQuiz/)**
</div>

Carreras de preguntas en directo para el aula. El profesor abre una sala y proyecta el mapa; los alumnos entran desde el móvil con un código o un QR y avanzan acertando. Funciona en el navegador, **sin cuentas, sin backend propio y sin claves de API**.

Proyecto de [Un Fantasma en el Sistema](https://www.unfantasmaenelsistema.com/), hecho con **React**, **TypeScript**, **Tailwind CSS** y **PeerJS (WebRTC)**.

![Carrera en marcha en la pantalla del profesor](./docs/screenshots/carrera.png)

| Sala del profesor | Móvil del alumno |
| --- | --- |
| ![Sala con código, QR y alumnos conectados](./docs/screenshots/sala.png) | <img src="./docs/screenshots/alumno.png" alt="Pregunta en el móvil del alumno" width="260" /> |

---

## Características principales

- **Multijugador P2P en tiempo real (topología en estrella):** usa [PeerJS](https://peerjs.com/) (`0.peerjs.com:443`, `serialization: 'json'`) con el equipo del profesor como único árbitro y fuente de verdad.
- **El profesor es el árbitro:** durante la partida no se envía a los alumnos cuál es la respuesta correcta. Las opciones llegan barajadas para cada uno, cada conexión solo puede jugar por su propio alumno y las preguntas falladas se desbloquean al terminar. Lee los [límites](#límites-que-conviene-conocer) antes de usarlo para poner nota.
- **Tolerancia a fallos y reconexión:** indicador visual de estado (`Conectando`, `En línea`, `Reconectando`, `Error`), reconexión automática del alumno si se corta el enlace y recuperación de su sesión tras pulsar `F5` (posición y pregunta activa). Los tiempos se cuentan con el reloj del profesor, aunque el móvil vaya desajustado.
- **Código QR proyectable y descargable:** miniatura en la sala, modal a pantalla grande para pizarra digital y descarga directa como póster **PNG** o vector **SVG**, además de enlace directo `?sala=CODIGO`.
- **Temporizador opcional por pregunta:** límites configurables (`Sin límite`, `15s`, `20s`, `30s`, `45s`, `60s`) con pausa sincronizada, fin de tiempo automático y **bonificación por rapidez** (hasta `+100 pts` adicionales sobre los `100 pts` base por acierto).
- **Modo por equipos o parejas:** de `2` a `6` grupos con reparto equilibrado automático, mezcla aleatoria, cambio manual haciendo clic en el equipo de cada alumno y **ranking agregado justo** (ordenado por progreso medio `%`, puntuación total y precisión).
- **Pistas y explicaciones:** pistas opcionales con `2s` de espera obligatoria y explicación breve tras acertar.
- **Rachas con escudo protector:** opción configurable (`3`, `4` o `5` aciertos seguidos) que evita el bloqueo temporal y retrocesos (Atajo de riesgo o Torre) en un fallo o fin de tiempo.
- **Ronda de repaso de fallos:** al finalizar, el profesor puede lanzar una mini-carrera express únicamente con las preguntas falladas sin alterar sus bancos permanentes; cada alumno ve además su lista personal *Tus preguntas a repasar*.
- **Preguntas con código e imágenes opcionales:** campos `codigo`, `imagen` e `imagenAlt` en el JSON v1.0, con bloque monoespaciado de consola y carga segura con texto alternativo.
- **Avatares elegibles por alumno:** 8 iconos (Fantasma, Cohete, Rayo, Chip, Llama, Escudo, Brújula, Corona) persistidos en la sesión y visibles en mapas, lobby, clasificación y podio.
- **Modo pizarra, confeti y sonido:** pantalla completa para proyector, confeti discreto al llegar a meta (respeta `prefers-reduced-motion`) y efectos de sonido suaves opcionales con control de silencio persistido.
- **Temas Oscuro, Claro y Alto contraste:** pensado para aulas muy iluminadas y pizarras digitales.
- **Resultados y evaluación:** podio final, tabla individual y por equipos, panel post-carrera de *Preguntas más falladas (para repasar en clase)* y exportación a **CSV** (separado por `;`, se abre bien en Excel en español) y **JSON**.
- **Atajos de teclado para alumnos:** teclas `1`–`4` para responder rápidamente desde ordenador.

---

## Los 4 recorridos

Cada partida cuenta con un mapa visual interactivo de inspiración realista que se proyecta en vivo en la pantalla del profesor y en vista compacta en el móvil del alumno:

| Recorrido | Escenario | Mecánica principal |
| :--- | :--- | :--- |
| **Carrera Sprint** | Circuito nocturno | Recta con casillas y meta a cuadros. Acertar avanza `+1`; fallar activa *cooldown*. |
| **Bifurcación** | Valle bosque / cañón | En cada tramo el alumno elige **Ruta segura** (fácil/media, `+1`) o **Atajo de riesgo** (difícil, `+2`, doble *cooldown* y opcional `-1` al fallar). |
| **Mapa de Sectores** | Archipiélago nocturno | Conquista cada isla/tema completando sus aciertos para desbloquear el **Nodo Jefe Final**. |
| **Ascenso por Torre** | Pico alpino al anochecer | Escala nivel a nivel hasta la bandera de la cima. Fallar baja `-1`, sin caer por debajo del último **checkpoint** alcanzado. |

---

## Bancos de preguntas incluidos

El gestor **Bancos de preguntas** permite cargar en un clic tres colecciones completas, filtrar dinámicamente por certificado o unidad formativa (`IFCT0209`, `IFCT0210`, `UF*`, `MF*`), activar temas individuales (`Solo este`), editar preguntas y exportar/importar archivos `.json`.

- **Demo** (`3` temas · `18` preguntas): Redes y Protocolos, Ciencia y Energía, Lógica y Matemáticas.
- **IFCT0209 — Sistemas Microinformáticos** (`9` temas · `108` preguntas únicas, `4 F / 4 M / 4 D` por tema).  
  Archivos individuales en [`public/bancos-ifct0209/`](./public/bancos-ifct0209/): `UF0852` (I y II), `UF0853` (I y II), `UF0854` (I y II), `UF0855`, `MF0221_2` (I y II).
- **IFCT0210 — Operación de Sistemas Informáticos** (`12` temas · `144` preguntas únicas, `4 F / 4 M / 4 D` por tema).  
  Archivos individuales en [`public/bancos-ifct0210/`](./public/bancos-ifct0210/): `UF1349` (I y II), `UF1350` (I y II), `UF1351` (I y II), `UF1352` (I y II), `UF1353` (I y II), `UF1354` (I y II).

---

## Formato JSON modular (v1.0)

Puedes crear tus propios temas o descargar la plantilla (`plantilla-tema-ghostquiz.json`) desde la interfaz. Todos los bancos siguen este esquema:

```json
{
  "schemaVersion": "1.0",
  "id": "mi-tema-redes",
  "titulo": "Redes Locales",
  "descripcion": "Conceptos básicos de LAN, switching y direccionamiento IPv4.",
  "color": "#22d3ee",
  "preguntas": [
    {
      "id": "redes-01",
      "dificultad": "facil",
      "enunciado": "¿Qué puerto TCP utiliza HTTPS por defecto?",
      "opciones": ["80", "22", "443", "3389"],
      "indiceCorrecta": 2,
      "explicacion": "HTTPS cifra el tráfico HTTP sobre TLS en el puerto TCP 443.",
      "pista": "Es un número de tres cifras distinto del 80."
    }
  ]
}
```

### Reglas de validación
- `schemaVersion`: debe ser `"1.0"`.
- `id` y `titulo`: texto no vacío.
- `color`: hexadecimal opcional (`#RRGGBB`, por defecto `#22d3ee`).
- `dificultad`: `"facil"`, `"media"` o `"dificil"`.
- `opciones`: entre `2` y `4` opciones no vacías.
- `indiceCorrecta`: entero entre `0` y `opciones.length - 1`.
- `explicacion`, `pista`, `codigo`, `imagen` e `imagenAlt`: opcionales (`imagen` admite `https://`, `http://`, rutas relativas `./` o `/`, y `data:image/...`).
- Los `id` de pregunta deben ser únicos dentro de cada archivo.

---

## Cómo usar GhostQuiz en el aula

1. **Profesor:** abre GhostQuiz → **Crear sala — Profesor**. Se genera un código corto de 6 caracteres legibles (sin `O`, `0`, `I`, `1`) y un código QR.
2. **Configura la partida:** elige recorrido, longitud, *cooldown*, temporizador, modo por equipos/parejas y temas activos desde **Bancos de preguntas**.
3. **Alumnos:** escanean el QR, abren el enlace `?sala=CODIGO` o escriben el código en **Unirme — Alumno** junto con su alias.
4. **En vivo:** el profesor pulsa **Iniciar carrera** y proyecta el mapa, el cronómetro y la clasificación (individual o por equipos).
5. **Cierre y repaso:** revisa el podio, el listado de **Preguntas más falladas** y descarga el informe en **CSV** o **JSON**.

---

## Límites que conviene conocer

- **La partida vive en la pestaña del profesor.** Si se cierra o se recarga, se pierde; el navegador pide confirmación antes.
- **Los bancos incluidos son públicos.** Sus respuestas están en este repositorio y en el código de la web, así que un alumno que sepa buscarlas puede verlas. Para una prueba con nota, importa tu propio banco JSON: ese solo está en el navegador del profesor.
- **Hace falta que la red permita WebRTC.** No hay servidor TURN propio, solo los públicos que trae PeerJS: si el centro lo bloquea o aísla los móviles entre sí, el alumno verá un aviso de que no se pudo abrir el enlace directo.
- **Máximo 60 alumnos por sala.** Se ha probado con 30 conexiones simuladas en el mismo equipo.
- Las imágenes con URL externa se descargan desde su servidor de origen en cada dispositivo.

---

## Desarrollo local y pruebas

Requisito: [Bun](https://bun.sh/).

```bash
bun install      # dependencias
bun run dev      # http://localhost:3000
bun run lint     # tipos
bun run test     # pruebas unitarias
bun run build    # genera dist/
```

Cada *push* a `main` comprueba tipos, pasa las pruebas, compila y publica en GitHub Pages con [`deploy.yml`](./.github/workflows/deploy.yml).

---

## Estructura del proyecto

```text
.
├── .github/workflows/deploy.yml   # Despliegue automático en GitHub Pages
├── public/
│   ├── bancos-ifct0209/           # 9 archivos JSON independientes (IFCT0209)
│   └── bancos-ifct0210/           # 12 archivos JSON independientes (IFCT0210)
├── src/
│   ├── assets/images/             # Escenarios realistas empaquetados por Vite
│   ├── components/
│   │   ├── Brand.tsx              # Logo y enlaces de la casa
│   │   ├── BankManager.tsx        # Editor/importador/exportador de bancos JSON
│   │   ├── ConfettiBurst.tsx      # Confeti discreto en canvas (respeta reduced-motion)
│   │   ├── ConnectionIndicator.tsx
│   │   ├── HostView.tsx           # Vista de proyector / árbitro (Profesor)
│   │   ├── QrCodeModal.tsx        # Código QR proyectable y descarga PNG/SVG
│   │   ├── QuestionMedia.tsx      # Bloques de código e imágenes opcionales
│   │   ├── StudentView.tsx        # Vista móvil/escritorio del alumno
│   │   ├── ThemeSwitcher.tsx      # Selector Oscuro / Claro / Alto contraste
│   │   └── TrackMaps.tsx          # 4 mapas realistas SVG + miniaturas
│   ├── data/
│   │   ├── banks.test.ts          # Comprueba que la longitud no delata la respuesta
│   │   ├── demoBanks.ts           # 3 temas de demostración
│   │   ├── ifct0209Banks.ts       # 9 temas IFCT0209 (108 preguntas)
│   │   └── ifct0210Banks.ts       # 12 temas IFCT0210 (144 preguntas)
│   ├── game/
│   │   ├── engine.ts              # Reglas, temporizador, escudos, repaso y equipos
│   │   ├── engine.test.ts         # Pruebas de reglas
│   │   ├── robustness.test.ts     # Pruebas de abandono, pausa, repaso y mensajes
│   │   └── tracks.ts              # Geometría de mapas y presets de equipos
│   ├── network/
│   │   ├── peerClient.ts          # Cliente P2P del alumno + sesión F5
│   │   ├── peerHost.ts            # Anfitrión P2P en estrella
│   │   └── protocol.ts            # Validación de mensajes y ajuste de relojes
│   ├── utils/
│   │   ├── avatars.tsx            # 8 avatares vectoriales para alumnos y mapas
│   │   ├── sound.ts               # Efectos de sonido suaves (Web Audio)
│   │   ├── theme.ts               # Persistencia y aplicación de tema visual
│   │   └── validation.ts          # Validación JSON, URLs seguras, códigos y CSV
│   ├── App.tsx
│   ├── index.css
│   └── types.ts
├── index.html
├── vite.config.ts                 # Configurado con base: './'
└── package.json
```

---

## Privacidad y almacenamiento

- **Sin cuentas ni servidores propios:** la comunicación ocurre directamente entre el navegador del profesor y los de los alumnos usando la señalización pública de PeerJS, que solo los pone en contacto.
- **Datos locales:** los bancos de preguntas personalizados se guardan en `localStorage` del navegador del profesor y la sesión temporal del alumno en `sessionStorage`. Los alias y las respuestas no se guardan en ninguna base de datos. Basta con un alias: no pidas nombres completos.

---

## Licencia

[MIT](./LICENSE) · Un fantasma en el sistema
