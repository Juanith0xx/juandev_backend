import { labStore } from '../services/lab.service.js';
const token = req => req.get('x-lab-session');
export const createSession = (_req, res) => res.status(201).json({ success: true, data: labStore.create() });
export const listTasks = (req, res) => { const data = labStore.list(token(req)); return res.json({ success: true, total: data.length, data }); };
export const getTask = (req, res) => res.json({ success: true, data: labStore.read(token(req), req.params.id) });
export const addTask = (req, res) => res.status(201).json({ success: true, data: labStore.add(token(req), req.body) });
export const updateTask = (req, res) => res.json({ success: true, data: labStore.update(token(req), req.params.id, req.body) });
export const deleteTask = (req, res) => { labStore.remove(token(req), req.params.id); return res.status(204).end(); };
export const resetTasks = (req, res) => res.json({ success: true, data: labStore.reset(token(req)) });
