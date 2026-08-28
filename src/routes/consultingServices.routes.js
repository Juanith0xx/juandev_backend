import { Router } from "express";

import {
  getPublicConsultingServices,
  getPublicConsultingServiceBySlug,
  getAdminConsultingServices,
  getAdminConsultingServiceById,
  createConsultingService,
  updateConsultingService,
  deleteConsultingService,
} from "../controllers/consultingServices.controller.js";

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
  getAdminConsultingServices
);

router.get(
  "/admin/:id",
  authMiddleware,
  adminMiddleware,
  getAdminConsultingServiceById
);

router.post(
  "/",
  authMiddleware,
  adminMiddleware,
  createConsultingService
);

router.patch(
  "/:id",
  authMiddleware,
  adminMiddleware,
  updateConsultingService
);

router.delete(
  "/:id",
  authMiddleware,
  adminMiddleware,
  deleteConsultingService
);

/* ============================================
   PUBLIC
============================================ */

router.get(
  "/",
  getPublicConsultingServices
);

router.get(
  "/:slug",
  getPublicConsultingServiceBySlug
);

export default router;