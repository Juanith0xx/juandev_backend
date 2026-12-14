import { randomBytes } from 'node:crypto';

export class LabError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}
const seed = () => [
  { id: 1, title: 'Diseñar arquitectura REST', completed: true },
  { id: 2, title: 'Implementar validaciones', completed: false },
];
export function createLabStore({ now = Date.now, ttl = 15 * 60_000, maxSessions = 500, maxTasks = 30 } = {}) {
  const sessions = new Map();
  function create() {
    const time = now();
    for (const [key, value] of sessions) if (value.expiresAt <= time) sessions.delete(key);
    if (sessions.size >= maxSessions) throw new LabError(503, 'Laboratorio ocupado. Intenta más tarde.');
    const token = randomBytes(32).toString('hex');
    const expiresAt = time + ttl;
    sessions.set(token, { expiresAt, tasks: seed(), nextId: 3 });
    return { token, expiresAt: new Date(expiresAt).toISOString() };
  }
  function get(token) {
    if (typeof token !== 'string' || !/^[a-f0-9]{64}$/.test(token)) throw new LabError(401, 'Se requiere una sesión de laboratorio.');
    const session = sessions.get(token);
    if (!session || session.expiresAt <= now()) {
      sessions.delete(token);
      throw new LabError(401, 'Sesión de laboratorio vencida o inexistente.');
    }
    return session;
  }
  function validate(body) {
    if (!body || typeof body !== 'object' || Array.isArray(body) || Object.keys(body).some(key => !['title', 'completed'].includes(key)) || typeof body.title !== 'string' || !body.title.trim() || body.title.trim().length > 120 || typeof body.completed !== 'boolean') {
      throw new LabError(400, 'JSON requerido: title (1–120 caracteres) y completed (booleano).');
    }
    return { title: body.title.trim(), completed: body.completed };
  }
  function locate(session, id) {
    if (typeof id !== 'string' || !/^[1-9]\d{0,8}$/.test(id)) throw new LabError(400, 'ID inválido.');
    const index = session.tasks.findIndex(task => task.id === Number(id));
    if (index < 0) throw new LabError(404, 'Tarea no encontrada.');
    return index;
  }
  return {
    create,
    list(token) { return get(token).tasks.map(task => ({ ...task })); },
    read(token, id) { const session = get(token); return { ...session.tasks[locate(session, id)] }; },
    add(token, body) {
      const session = get(token); const fields = validate(body);
      if (session.tasks.length >= maxTasks) throw new LabError(409, 'Límite de tareas alcanzado. Elimina una tarea o reinicia la sesión.');
      const task = { id: session.nextId++, ...fields }; session.tasks.push(task); return { ...task };
    },
    update(token, id, body) {
      const session = get(token); const index = locate(session, id); const fields = validate(body);
      session.tasks[index] = { id: Number(id), ...fields }; return { ...session.tasks[index] };
    },
    remove(token, id) { const session = get(token); session.tasks.splice(locate(session, id), 1); },
    reset(token) { const session = get(token); session.tasks = seed(); session.nextId = 3; return session.tasks.map(task => ({ ...task })); },
  };
}
export const labStore = createLabStore();
