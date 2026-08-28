import { Router } from "express";

import {
  getPublicExperiences,
  getAdminExperiences,
  getAdminExperienceById,
  createExperience,
  updateExperience,
  deleteExperience,
} from "../controllers/experiences.controller.js";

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
  getAdminExperiences
);

router.get(
  "/admin/:id",
  authMiddleware,
  adminMiddleware,
  getAdminExperienceById
);

router.post(
  "/",
  authMiddleware,
  adminMiddleware,
  createExperience
);

router.patch(
  "/:id",
  authMiddleware,
  adminMiddleware,
  updateExperience
);

router.delete(
  "/:id",
  authMiddleware,
  adminMiddleware,
  deleteExperience
);

/* ============================================
   PÚBLICO
============================================ */

router.get("/", getPublicExperiences);

export default router;