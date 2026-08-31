import express, {
  Router,
} from "express";

import {
  deleteAsset,
  getAdminStorageStatus,
  uploadAsset,
} from "../controllers/storage.controller.js";

import {
  authMiddleware,
} from "../middleware/auth.middleware.js";

import {
  adminMiddleware,
} from "../middleware/admin.middleware.js";

const router = Router();

/* ============================================
   ADMIN - STATUS
============================================ */

router.get(
  "/status",
  authMiddleware,
  adminMiddleware,
  getAdminStorageStatus
);

/* ============================================
   ADMIN - UPLOAD

   El frontend envía el archivo como body binario.
   El límite actual del módulo es 8 MB.
============================================ */

router.post(
  "/upload",
  authMiddleware,
  adminMiddleware,
  express.raw({
    type: () => true,
    limit: "8mb",
  }),
  uploadAsset
);

/* ============================================
   ADMIN - DELETE
============================================ */

router.delete(
  "/object",
  authMiddleware,
  adminMiddleware,
  deleteAsset
);

export default router;
