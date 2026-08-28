import { Router } from "express";

import {
  getProjectImages,
  getAdminProjectImages,
  createProjectImage,
  updateProjectImage,
  deleteProjectImage,
} from "../controllers/projectImages.controller.js";

import { authMiddleware } from "../middleware/auth.middleware.js";
import { adminMiddleware } from "../middleware/admin.middleware.js";

const router = Router();

/* ============================================
   PÚBLICO
============================================ */

router.get(
  "/project/:projectId",
  getProjectImages
);

/* ============================================
   ADMIN
============================================ */

router.get(
  "/admin/project/:projectId",
  authMiddleware,
  adminMiddleware,
  getAdminProjectImages
);

router.post(
  "/project/:projectId",
  authMiddleware,
  adminMiddleware,
  createProjectImage
);

router.patch(
  "/:id",
  authMiddleware,
  adminMiddleware,
  updateProjectImage
);

router.delete(
  "/:id",
  authMiddleware,
  adminMiddleware,
  deleteProjectImage
);

export default router;