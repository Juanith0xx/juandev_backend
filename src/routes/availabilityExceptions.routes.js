import { Router } from "express";

import {
  getPublicAvailabilityExceptions,
  getAdminAvailabilityExceptions,
  getAdminAvailabilityExceptionById,
  createAvailabilityException,
  updateAvailabilityException,
  deleteAvailabilityException,
} from "../controllers/availabilityExceptions.controller.js";

import { authMiddleware } from "../middleware/auth.middleware.js";
import { adminMiddleware } from "../middleware/admin.middleware.js";

const router = Router();

/* ADMIN */

router.get(
  "/admin",
  authMiddleware,
  adminMiddleware,
  getAdminAvailabilityExceptions
);

router.get(
  "/admin/:id",
  authMiddleware,
  adminMiddleware,
  getAdminAvailabilityExceptionById
);

router.post(
  "/",
  authMiddleware,
  adminMiddleware,
  createAvailabilityException
);

router.patch(
  "/:id",
  authMiddleware,
  adminMiddleware,
  updateAvailabilityException
);

router.delete(
  "/:id",
  authMiddleware,
  adminMiddleware,
  deleteAvailabilityException
);

/* PUBLIC */

router.get(
  "/",
  getPublicAvailabilityExceptions
);

export default router;