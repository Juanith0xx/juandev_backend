import { Router } from "express";

import {
  getPublicServices,
  getPublicServiceBySlug,
  getAdminServices,
  getAdminServiceById,
  createService,
  updateService,
  deleteService,
} from "../controllers/services.controller.js";

import { authMiddleware } from "../middleware/auth.middleware.js";
import { adminMiddleware } from "../middleware/admin.middleware.js";

const router = Router();

/* ============================================
   ADMIN
============================================ */

router.get(
  "/admin",
  authMiddleware,
  adminMiddleware,
  getAdminServices
);

router.get(
  "/admin/:id",
  authMiddleware,
  adminMiddleware,
  getAdminServiceById
);

router.post(
  "/",
  authMiddleware,
  adminMiddleware,
  createService
);

router.patch(
  "/:id",
  authMiddleware,
  adminMiddleware,
  updateService
);

router.delete(
  "/:id",
  authMiddleware,
  adminMiddleware,
  deleteService
);

/* ============================================
   PUBLICO
============================================ */

router.get("/", getPublicServices);

router.get("/:slug", getPublicServiceBySlug);

export default router;