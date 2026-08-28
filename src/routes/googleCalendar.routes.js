import { Router } from "express";

import {
  getGoogleOAuthUrl,
  googleOAuthCallback,
  getGoogleCalendarStatus,
  testGoogleCalendar,
  disconnectGoogleCalendarController,
} from "../controllers/googleCalendar.controller.js";

import {
  authMiddleware,
} from "../middleware/auth.middleware.js";

import {
  adminMiddleware,
} from "../middleware/admin.middleware.js";

const router = Router();

/* ============================================
   ADMIN
============================================ */

router.get(
  "/status",
  authMiddleware,
  adminMiddleware,
  getGoogleCalendarStatus
);

router.get(
  "/oauth/url",
  authMiddleware,
  adminMiddleware,
  getGoogleOAuthUrl
);

router.get(
  "/test",
  authMiddleware,
  adminMiddleware,
  testGoogleCalendar
);


router.delete(
  "/disconnect",
  authMiddleware,
  adminMiddleware,
  disconnectGoogleCalendarController
);

/* ============================================
   GOOGLE CALLBACK
============================================ */

router.get(
  "/oauth/callback",
  googleOAuthCallback
);

export default router;