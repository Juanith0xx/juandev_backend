import { Router } from "express";

import {
  getPublicProjects,
  getPublicProjectBySlug,
  getAdminProjects,
  createProject,
  updateProject,
  deleteProject,
  updateProjectTechnologies,
} from "../controllers/projects.controller.js";

import { authMiddleware } from "../middleware/auth.middleware.js";
import { adminMiddleware } from "../middleware/admin.middleware.js";

const router = Router();

/* ============================================
   RUTAS ADMINISTRATIVAS
============================================ */

/**
 * GET /api/projects/admin
 *
 * Obtiene todos los proyectos:
 * - publicados
 * - no publicados
 * - destacados
 * - confidenciales
 *
 * Requiere autenticación ADMIN.
 */
router.get(
  "/admin",
  authMiddleware,
  adminMiddleware,
  getAdminProjects
);

/**
 * POST /api/projects
 *
 * Crea un nuevo proyecto.
 *
 * Requiere autenticación ADMIN.
 */
router.post(
  "/",
  authMiddleware,
  adminMiddleware,
  createProject
);

/**
 * PUT /api/projects/:id/technologies
 *
 * Reemplaza las tecnologías asociadas
 * a un proyecto.
 *
 * Body esperado:
 *
 * {
 *   "technology_ids": [
 *     "uuid-1",
 *     "uuid-2"
 *   ]
 * }
 *
 * Requiere autenticación ADMIN.
 */
router.put(
  "/:id/technologies",
  authMiddleware,
  adminMiddleware,
  updateProjectTechnologies
);

/**
 * PATCH /api/projects/:id
 *
 * Actualiza parcialmente un proyecto existente.
 *
 * Requiere autenticación ADMIN.
 */
router.patch(
  "/:id",
  authMiddleware,
  adminMiddleware,
  updateProject
);

/**
 * DELETE /api/projects/:id
 *
 * Elimina un proyecto.
 *
 * Las relaciones configuradas mediante
 * ON DELETE CASCADE serán eliminadas
 * automáticamente.
 *
 * Requiere autenticación ADMIN.
 */
router.delete(
  "/:id",
  authMiddleware,
  adminMiddleware,
  deleteProject
);

/* ============================================
   RUTAS PÚBLICAS
============================================ */

/**
 * GET /api/projects
 *
 * Devuelve únicamente proyectos publicados.
 */
router.get(
  "/",
  getPublicProjects
);

/**
 * GET /api/projects/:slug
 *
 * Devuelve el detalle de un proyecto publicado.
 *
 * IMPORTANTE:
 * Esta ruta debe mantenerse después de /admin
 * para evitar que "admin" pueda ser interpretado
 * como el slug de un proyecto.
 */
router.get(
  "/:slug",
  getPublicProjectBySlug
);

export default router;