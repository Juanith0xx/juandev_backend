import { Router } from "express";

import {
  login,
  getMe,
} from "../controllers/auth.controller.js";

import { authMiddleware } from "../middleware/auth.middleware.js";
import { authRateLimiter } from "../middleware/rateLimit.middleware.js";

const router = Router();

/* ============================================
   PUBLIC
============================================ */

router.post("/login", authRateLimiter, login);

/* ============================================
   PRIVATE
============================================ */

router.get("/me", authMiddleware, getMe);

export default router;