import { Router } from "express";

import {
  getAvailableSlots,
} from "../controllers/availability.controller.js";

const router = Router();

/* ============================================
   PUBLIC
============================================ */

router.get(
  "/slots",
  getAvailableSlots
);

export default router;