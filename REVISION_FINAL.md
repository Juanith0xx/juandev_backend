# Revisión final del backend

## Estado

El backend queda preparado para comenzar el frontend.

## Correcciones y mejoras aplicadas

- Corregida la migración inicial de `experiences` que tenía `is_current` duplicado.
- Migración 006 de tarifas por hora convertida a una versión segura/idempotente.
- Agregado runner de migraciones: `npm run migrate`.
- `availability_exceptions` ahora crea, edita y devuelve `repeats_yearly`, incluyendo coincidencia anual por mes/día.
- Workflow de reservas conserva `no_show_at` y mensajes administrativos claros.
- Google Calendar incluye endpoint de desconexión y revocación best-effort del token.
- El callback OAuth ya no expone el error recibido y Morgan no registra `code/state` del callback en desarrollo.
- Los eventos de Google Calendar ya no incluyen `admin_notes` en la descripción enviada al cliente.
- Endpoints públicos de proyectos protegen datos de proyectos confidenciales: cliente, portada, demo y repositorio.
- Las imágenes públicas de proyectos solo se entregan para proyectos publicados y no confidenciales.
- La portada de `projects.cover_image_url` se sincroniza cuando una imagen se marca como cover.
- Agregado Storage opcional sobre Supabase vía REST, sin dependencias adicionales.
- Agregados límites de solicitudes globales, login y formularios públicos.
- CORS admite múltiples frontends separados por coma.
- Autenticación privada vuelve a validar usuario activo/rol contra PostgreSQL en cada request.
- Validación de variables de entorno al iniciar.
- Graceful shutdown para Railway/Node.
- `.env.example` ampliado para PostgreSQL, Google Calendar, Storage y producción.
- Agregado `npm run check` para validar sintaxis de todo el backend.

## Verificaciones ejecutadas

- `npm run check`: OK.
- `npm ls --depth=0`: OK.
- `npm audit --omit=dev --offline`: 0 vulnerabilidades conocidas en el lockfile actual.
- Arranque de Express con variables de entorno de prueba: OK.
- Endpoint raíz y 404: OK.
- CORS permitido/bloqueado: OK.
- Rate limiting de login: el intento 11 dentro de la ventana responde 429.
- Servicio Supabase Storage probado contra un servidor HTTP mock: upload/delete OK.

## Verificación externa pendiente

No se ejecutaron migraciones contra la base `portfolio_dev` desde este entorno porque esa PostgreSQL vive en el equipo local. Ejecutar `npm run migrate` localmente para registrar/aplicar el set final de migraciones.

Supabase Storage requiere crear/configurar el bucket antes de usar uploads reales.

La integración Google Calendar/Meet ya había sido validada funcionalmente con el backend y la cuenta Google conectada; después de reemplazar el código conviene ejecutar nuevamente `GET /api/google-calendar/status` y `/test` como smoke test.
