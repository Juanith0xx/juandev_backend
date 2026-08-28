import { Router } from "express";

import {
  getPublicCertifications,
  getAdminCertifications,
  createCertification,
  updateCertification,
  deleteCertification,
} from "../controllers/certifications.controller.js";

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
  getAdminCertifications
);

router.post(
  "/",
  authMiddleware,
  adminMiddleware,
  createCertification
);

router.patch(
  "/:id",
  authMiddleware,
  adminMiddleware,
  updateCertification
);

router.delete(
  "/:id",
  authMiddleware,
  adminMiddleware,
  deleteCertification
);

/* ============================================
   PÚBLICO
============================================ */

router.get("/", getPublicCertifications);

export default router;