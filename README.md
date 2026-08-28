# Portafolio Backend

Backend Node.js + Express + PostgreSQL para el portafolio profesional.

## Requisitos

- Node.js 20 o superior
- PostgreSQL
- Google Calendar API (opcional hasta conectar agenda)
- Supabase Storage (opcional hasta configurar archivos)

## Instalación

```bash
npm install
```

Copia `.env.example` a `.env` y completa las variables privadas localmente.

## Base de datos

Ejecutar migraciones:

```bash
npm run migrate
```

Crear/actualizar administrador:

```bash
npm run seed:admin
```

Iniciar desarrollo:

```bash
npm run dev
```

Producción:

```bash
npm start
```

## Google Calendar

Rutas administrativas:

- `GET /api/google-calendar/status`
- `GET /api/google-calendar/oauth/url`
- `GET /api/google-calendar/test`
- `DELETE /api/google-calendar/disconnect`
- Callback: `GET /api/google-calendar/oauth/callback`

Las reservas confirmadas crean evento + Google Meet. Las canceladas o rechazadas eliminan el evento. `COMPLETED` y `NO_SHOW` conservan el evento histórico.

## Storage

Configurar:

```env
SUPABASE_URL=
SUPABASE_SERVICE_ROLE_KEY=
SUPABASE_STORAGE_BUCKET=portfolio-assets
```

El bucket debe ser público para que las URLs devueltas puedan mostrarse en el portafolio.

### Subir archivo

`POST /api/storage/upload`

Requiere Bearer ADMIN.

Enviar el archivo como cuerpo binario (`raw`) y estos headers:

- `Content-Type`: `image/jpeg`, `image/png`, `image/webp`, `image/avif`, `image/gif` o `application/pdf`
- `X-File-Name`: nombre original del archivo
- `X-Folder`: por ejemplo `projects`, `certifications` o `general`

Tamaño máximo: 8 MB.

La respuesta devuelve `asset.path` y `asset.public_url`.

### Eliminar archivo

`DELETE /api/storage/object`

Body JSON:

```json
{
  "path": "projects/2026-08-26/archivo.jpg"
}
```

También acepta `public_url` en lugar de `path`.

## Seguridad

- Helmet
- CORS por lista de orígenes (`FRONTEND_URL` acepta varias URLs separadas por coma)
- Rate limiting global
- Rate limiting reforzado para login y formularios públicos
- JWT para rutas privadas
- Tokens de Google Calendar cifrados con AES-256-GCM
- Proyectos confidenciales no exponen cliente, imágenes, demo ni repositorio en endpoints públicos

## Pagos

La versión actual no procesa pagos online. `hourly_rate_at_booking` y `total_amount` son únicamente el snapshot del valor comercial de la reserva.

## Antes de producción

1. Ejecutar `npm run migrate` contra la base de datos de producción.
2. Ejecutar `npm run seed:admin` solo después de configurar las variables `ADMIN_*`.
3. Cambiar `FRONTEND_URL` a la URL real de Vercel (puede incluir varias URLs separadas por coma).
4. Cambiar `GOOGLE_REDIRECT_URI` a la URL pública de Railway y agregarla también al cliente OAuth en Google Cloud.
5. Crear el bucket público indicado por `SUPABASE_STORAGE_BUCKET` si se utilizará carga de archivos.
6. Mantener `.env` fuera de Git. El ZIP de entrega no incluye secretos.

Los correos transaccionales propios del portafolio no están incluidos todavía. Las invitaciones de reservas confirmadas sí son enviadas por Google Calendar mediante el evento creado.
