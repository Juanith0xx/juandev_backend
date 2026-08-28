import { Router } from "express";

import {
  getPublicTechnologies,
  getAdminTechnologies,
  createTechnology,
  updateTechnology,
  deleteTechnology,
} from "../controllers/technologies.controller.js";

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
  getAdminTechnologies
);

router.post(
  "/",
  authMiddleware,
  adminMiddleware,
  createTechnology
);

router.patch(
  "/:id",
  authMiddleware,
  adminMiddleware,
  updateTechnology
);

router.delete(
  "/:id",
  authMiddleware,
  adminMiddleware,
  deleteTechnology
);

/* ============================================
   PÚBLICO
============================================ */

router.get("/", getPublicTechnologies);

export default router;