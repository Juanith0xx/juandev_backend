import {readPortal} from "./src/services/clientPortal.js";
import commercialProjects from "./src/routes/commercialProjects.routes.js";
import quoteCatalogRoutes from "./src/routes/quoteCatalog.routes.js";
import "dotenv/config";

import express from "express";
import cors from "cors";
import helmet from "helmet";
import morgan from "morgan";

import db from "./src/config/db.js";
import {
  validateEnvironment,
} from "./src/config/env.js";

import {
  globalRateLimiter,
} from "./src/middleware/rateLimit.middleware.js";

import labRoutes from "./src/routes/lab.routes.js";
import healthRoutes from "./src/routes/health.routes.js";
import crmRoutes from "./src/routes/crm.routes.js";
import quotesRoutes from "./src/routes/quotes.routes.js";
import authRoutes from "./src/routes/auth.routes.js";
import projectRoutes from "./src/routes/projects.routes.js";
import technologyRoutes from "./src/routes/technologies.routes.js";
import projectImagesRoutes from "./src/routes/projectImages.routes.js";
import experiencesRoutes from "./src/routes/experiences.routes.js";
import certificationsRoutes from "./src/routes/certifications.routes.js";
import testimonialsRoutes from "./src/routes/testimonials.routes.js";
import leadsRoutes from "./src/routes/leads.routes.js";
import servicesRoutes from "./src/routes/services.routes.js";
import consultingServicesRoutes from "./src/routes/consultingServices.routes.js";
import availabilityRulesRoutes from "./src/routes/availabilityRules.routes.js";
import availabilityExceptionsRoutes from "./src/routes/availabilityExceptions.routes.js";
import availabilityRoutes from "./src/routes/availability.routes.js";
import bookingsRoutes from "./src/routes/bookings.routes.js";
import googleCalendarRoutes from "./src/routes/googleCalendar.routes.js";
import storageRoutes from "./src/routes/storage.routes.js";

validateEnvironment();

const app = express();

const PORT =
  Number(process.env.PORT) ||
  3000;

/* ============================================
   CONFIGURACIÓN GENERAL
============================================ */

app.disable("x-powered-by");

/*
  Railway / reverse proxy.
  Necesario para que req.ip represente al cliente
  correctamente y el rate limiting funcione bien.
*/
app.set("trust proxy", 1);

/* ============================================
   SEGURIDAD
============================================ */

app.use(helmet());

app.use(globalRateLimiter);

/* ============================================
   CORS
============================================ */

const allowedOrigins = (
  process.env.FRONTEND_URL ||
  "http://localhost:5173"
)
  .split(",")
  .map((origin) =>
    origin.trim()
  )
  .filter(Boolean);

app.use(
  cors({
    origin: (origin, callback) => {
      /*
        Requests sin Origin:
        Insomnia, Postman, backend-to-backend,
        health checks, etc.
      */
      if (!origin) {
        return callback(null, true);
      }

      if (
        allowedOrigins.includes(
          origin
        )
      ) {
        return callback(null, true);
      }

      const error = new Error(
        "Origen no permitido por CORS"
      );

      error.statusCode = 403;

      return callback(error);
    },
    credentials: true,
  })
);

// Lab: CORS y seguridad global ya aplicados; parser propio de 8 KB.
app.use("/api/lab", labRoutes);
app.get("/api/client-portal/:id",readPortal(db));
app.use("/api/commercial-projects",commercialProjects);

/* ============================================
   BODY PARSERS
============================================ */

app.use(
  express.json({
    limit: "1mb",
  })
);

app.use(
  express.urlencoded({
    extended: true,
    limit: "1mb",
  })
);

/* ============================================
   LOGS
============================================ */

if (
  process.env.NODE_ENV ===
  "development"
) {
  app.use(
    morgan("dev", {
      /*
        El callback OAuth contiene code/state en query string.
        No lo registramos para evitar exponer credenciales
        temporales en la consola.
      */
      skip: (req) =>
        req.path ===
        "/api/google-calendar/oauth/callback" || req.path === "/api/quotes/gmail/callback",
    })
  );
}

/* ============================================
   RUTA PRINCIPAL
============================================ */

app.use("/api/quote-catalog", quoteCatalogRoutes);

app.use("/api/crm", crmRoutes);
app.use("/api/quotes", quotesRoutes);

app.get("/", (req, res) => {
  return res.status(200).json({
    success: true,
    message:
      "Portfolio Backend API",
    environment:
      process.env.NODE_ENV ||
      "development",
  });
});

/* ============================================
   RUTAS API
============================================ */

app.use(
  "/api/health",
  healthRoutes
);

app.use(
  "/api/auth",
  authRoutes
);

app.use(
  "/api/projects",
  projectRoutes
);

app.use(
  "/api/technologies",
  technologyRoutes
);

app.use(
  "/api/project-images",
  projectImagesRoutes
);

app.use(
  "/api/experiences",
  experiencesRoutes
);

app.use(
  "/api/certifications",
  certificationsRoutes
);

app.use(
  "/api/testimonials",
  testimonialsRoutes
);

app.use(
  "/api/leads",
  leadsRoutes
);

app.use(
  "/api/services",
  servicesRoutes
);

app.use(
  "/api/consulting-services",
  consultingServicesRoutes
);

app.use(
  "/api/availability-rules",
  availabilityRulesRoutes
);

app.use(
  "/api/availability-exceptions",
  availabilityExceptionsRoutes
);

app.use(
  "/api/availability",
  availabilityRoutes
);

app.use(
  "/api/bookings",
  bookingsRoutes
);

app.use(
  "/api/google-calendar",
  googleCalendarRoutes
);

app.use(
  "/api/storage",
  storageRoutes
);

/* ============================================
   RUTA NO ENCONTRADA
============================================ */

app.use((req, res) => {
  return res.status(404).json({
    success: false,
    message: "Ruta no encontrada",
    path: req.originalUrl,
  });
});

/* ============================================
   MANEJO GLOBAL DE ERRORES
============================================ */

app.use(
  (error, req, res, next) => {
    console.error(
      "❌ Error global:",
      error
    );

    const statusCode =
      error.status ||
      error.statusCode ||
      500;

    if (
      error.type ===
      "entity.too.large"
    ) {
      return res.status(413).json({
        success: false,
        message:
          "El contenido enviado supera el tamaño permitido",
      });
    }

    return res
      .status(statusCode)
      .json({
        success: false,
        message:
          process.env.NODE_ENV ===
            "production" &&
          statusCode >= 500
            ? "Error interno del servidor"
            : error.message ||
              "Error interno del servidor",
      });
  }
);

/* ============================================
   SERVIDOR
============================================ */

const server = app.listen(PORT, (error) => {
    if (error) {
      console.error(`No se pudo iniciar la API en el puerto ${PORT}:`, error.message);
      process.exit(1);
    }
    console.log("");
    console.log(
      "====================================="
    );
    console.log(
      "🚀 PORTFOLIO API"
    );
    console.log(
      `🌐 http://localhost:${PORT}`
    );
    console.log(
      `⚙️  Environment: ${
        process.env.NODE_ENV ||
        "development"
      }`
    );
    console.log(
      "====================================="
    );
    console.log("");
  }
);

/* ============================================
   GRACEFUL SHUTDOWN
============================================ */

let shuttingDown = false;

const shutdown = async (
  signal
) => {
  if (shuttingDown) {
    return;
  }

  shuttingDown = true;

  console.log(
    `\n${signal} recibido. Cerrando backend...`
  );

  server.close(async () => {
    try {
      await db.end();
    } catch (error) {
      console.error(
        "Error cerrando PostgreSQL:",
        error
      );
    } finally {
      process.exit(0);
    }
  });

  setTimeout(() => {
    process.exit(1);
  }, 10_000).unref();
};

process.on(
  "SIGTERM",
  () => shutdown("SIGTERM")
);

process.on(
  "SIGINT",
  () => shutdown("SIGINT")
);

export default app;
