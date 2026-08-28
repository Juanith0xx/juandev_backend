import { Router } from "express";

import {
  getPublicAvailabilityRules,
  getAdminAvailabilityRules,
  getAdminAvailabilityRuleById,
  createAvailabilityRule,
  updateAvailabilityRule,
  deleteAvailabilityRule,
} from "../controllers/availabilityRules.controller.js";

import { authMiddleware } from "../middleware/auth.middleware.js";
import { adminMiddleware } from "../middleware/admin.middleware.js";

const router = Router();

/* ADMIN */

router.get(
  "/admin",
  authMiddleware,
  adminMiddleware,
  getAdminAvailabilityRules
);

router.get(
  "/admin/:id",
  authMiddleware,
  adminMiddleware,
  getAdminAvailabilityRuleById
);

router.post(
  "/",
  authMiddleware,
  adminMiddleware,
  createAvailabilityRule
);

router.patch(
  "/:id",
  authMiddleware,
  adminMiddleware,
  updateAvailabilityRule
);

router.delete(
  "/:id",
  authMiddleware,
  adminMiddleware,
  deleteAvailabilityRule
);

/* PUBLIC */

router.get(
  "/",
  getPublicAvailabilityRules
);

export default router;