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

router.get(
  "/status",
  authMiddleware,
  adminMiddleware,
  getAdminStorageStatus
);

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

router.delete(
  "/object",
  authMiddleware,
  adminMiddleware,
  deleteAsset
);

export default router;
