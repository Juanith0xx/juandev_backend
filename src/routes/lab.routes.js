import express from 'express';
import { labRateLimit } from '../middleware/labRateLimit.js';
import { LabError } from '../services/lab.service.js';
import * as controller from '../controllers/lab.controller.js';
const router = express.Router();
router.use((_req, res, next) => {
  res.set('Cache-Control', 'no-store');
  res.set('Access-Control-Expose-Headers', 'Retry-After, Cache-Control, Content-Type');
  next();
});
router.use(labRateLimit);
router.use(express.json({ limit: '8kb', strict: true }));
router.post('/sessions', controller.createSession);
router.post('/reset', controller.resetTasks);
router.get('/tasks', controller.listTasks);
router.post('/tasks', controller.addTask);
router.get('/tasks/:id', controller.getTask);
router.put('/tasks/:id', controller.updateTask);
router.delete('/tasks/:id', controller.deleteTask);
router.use((_req, res) => res.status(404).json({ success: false, message: 'Endpoint del laboratorio no disponible.' }));
router.use((error, _req, res, _next) => {
  if (error instanceof LabError) return res.status(error.status).json({ success: false, message: error.message });
  if (error.type === 'entity.too.large') return res.status(413).json({ success: false, message: 'Máximo 8 KB por petición.' });
  if (error.status === 400) return res.status(400).json({ success: false, message: 'JSON inválido.' });
  return res.status(500).json({ success: false, message: 'Error interno del laboratorio.' });
});
export default router;
