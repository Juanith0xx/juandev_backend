import { Router } from "express";

import {
  createBooking,
  getAdminBookings,
  getAdminBookingById,
  updateBooking,
  updateBookingStatus,
} from "../controllers/bookings.controller.js";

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
  getAdminBookings
);

router.get(
  "/admin/:id",
  authMiddleware,
  adminMiddleware,
  getAdminBookingById
);

router.patch(
  "/:id/status",
  authMiddleware,
  adminMiddleware,
  updateBookingStatus
);

router.patch(
  "/:id",
  authMiddleware,
  adminMiddleware,
  updateBooking
);

/* ============================================
   PUBLIC
============================================ */

router.post(
  "/",
  publicWriteRateLimiter,
  createBooking
);

export default router;