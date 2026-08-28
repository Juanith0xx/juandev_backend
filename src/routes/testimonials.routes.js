import { Router } from "express";

import {
  getPublicTestimonials,
  getAdminTestimonials,
  getAdminTestimonialById,
  createTestimonial,
  updateTestimonial,
  updateTestimonialStatus,
  deleteTestimonial,
} from "../controllers/testimonials.controller.js";

import { authMiddleware } from "../middleware/auth.middleware.js";
import { adminMiddleware } from "../middleware/admin.middleware.js";
import { publicWriteRateLimiter } from "../middleware/rateLimit.middleware.js";

const router = Router();

/* ============================================
   ADMIN
============================================ */

router.get(
  "/admin",
  authMiddleware,
  adminMiddleware,
  getAdminTestimonials
);

router.get(
  "/admin/:id",
  authMiddleware,
  adminMiddleware,
  getAdminTestimonialById
);

router.patch(
  "/:id/status",
  authMiddleware,
  adminMiddleware,
  updateTestimonialStatus
);

router.patch(
  "/:id",
  authMiddleware,
  adminMiddleware,
  updateTestimonial
);

router.delete(
  "/:id",
  authMiddleware,
  adminMiddleware,
  deleteTestimonial
);

/* ============================================
   PÚBLICO
============================================ */

router.get("/", getPublicTestimonials);

router.post(
  "/",
  publicWriteRateLimiter,
  createTestimonial
);

export default router;