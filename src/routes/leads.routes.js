import { Router } from "express";

import {
  createLead,
  getAdminLeads,
  getAdminLeadById,
  updateLead,
  updateLeadStatus,
  deleteLead,
} from "../controllers/leads.controller.js";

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
  getAdminLeads
);

router.get(
  "/admin/:id",
  authMiddleware,
  adminMiddleware,
  getAdminLeadById
);

router.patch(
  "/:id/status",
  authMiddleware,
  adminMiddleware,
  updateLeadStatus
);

router.patch(
  "/:id",
  authMiddleware,
  adminMiddleware,
  updateLead
);

router.delete(
  "/:id",
  authMiddleware,
  adminMiddleware,
  deleteLead
);

/* ============================================
   PUBLICO
============================================ */

router.post(
  "/",
  publicWriteRateLimiter,
  createLead
);

export default router;