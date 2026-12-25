import { Router } from 'express';
import { z } from 'zod';
import { getDb } from '../db/database.js';
import { requireAuth } from '../middleware/auth.js';
import { asyncHandler, HttpError } from '../middleware/error.js';
import { isValidDateStr, normalizeGoalRow } from '../utils/dates.js';

const router = Router();
router.use(requireAuth);

const createGoalSchema = z.object({
  title: z.string().trim().min(1, 'Hedef başlığı gerekli.').max(120),
  description: z.string().trim().max(500).optional(),
  icon: z.string().trim().max(40).optional(),
  color: z.string().trim().max(24).optional(),
  habitId: z.number().int().positive().nullable().optional(),
  targetDate: z.string().refine(isValidDateStr, 'Geçerli bir hedef tarihi girin.').nullable().optional(),
  status: z.enum(['active', 'completed', 'archived']).optional(),
  steps: z.array(z.string().trim().min(1).max(200)).optional(),
});

const updateGoalSchema = createGoalSchema.omit({ steps: true }).partial();

const createStepSchema = z.object({
  title: z.string().trim().min(1, 'Adım başlığı gerekli.').max(200),
  sortOrder: z.number().int().min(0).optional(),
});

const updateStepSchema = z.object({
  title: z.string().trim().min(1).max(200).optional(),
  sortOrder: z.number().int().min(0).optional(),
  completed: z.boolean().optional(),
});

function loadGoalWithSteps(userId: number, goalId: number) {
  const db = getDb();
  const row = db
    .prepare('SELECT * FROM goals WHERE id = ? AND user_id = ?')
    .get(goalId, userId) as Record<string, unknown> | undefined;
  if (!row) return null;

  const base = normalizeGoalRow(row);
  const steps = db
    .prepare('SELECT * FROM goal_steps WHERE goal_id = ? ORDER BY sort_order ASC, id ASC')
    .all(goalId) as Array<{
      id: number;
      goal_id: number;
      title: string;
      sort_order: number;
      completed: number;
      completed_at: string | null;
    }>;

  const normalizedSteps = steps.map((s) => ({
    id: Number(s.id),
    goal_id: Number(s.goal_id),
    title: s.title,
    sort_order: Number(s.sort_order),
    completed: Boolean(s.completed),
    completed_at: s.completed_at,
  }));

  const completedCount = normalizedSteps.filter((s) => s.completed).length;
  const progressPercent =
    normalizedSteps.length === 0 ? 0 : Math.round((completedCount / normalizedSteps.length) * 100);

  return {
    ...base,
    steps: normalizedSteps,
    completedStepsCount: completedCount,
    totalStepsCount: normalizedSteps.length,
    progressPercent,
  };
}

router.get(
  '/',
  asyncHandler((req, res) => {
    const db = getDb();
    const userId = req.user!.id;
    const rows = db
      .prepare('SELECT id FROM goals WHERE user_id = ? ORDER BY created_at DESC, id DESC')
      .all(userId) as Array<{ id: number }>;

    const goals = rows
      .map((r) => loadGoalWithSteps(userId, Number(r.id)))
      .filter((g): g is NonNullable<typeof g> => g !== null);

    res.json({ goals });
  })
);

router.get(
  '/:id',
  asyncHandler((req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) throw new HttpError(400, 'Geçersiz hedef ID.');
    const goal = loadGoalWithSteps(req.user!.id, id);
    if (!goal) throw new HttpError(404, 'Hedef bulunamadı.');
    res.json({ goal });
  })
);

router.post(
  '/',
  asyncHandler((req, res) => {
    const body = createGoalSchema.parse(req.body);
    const db = getDb();
    const userId = req.user!.id;

    let habitId: number | null = null;
    if (body.habitId !== undefined && body.habitId !== null) {
      const habit = db
        .prepare('SELECT id FROM habits WHERE id = ? AND user_id = ?')
        .get(body.habitId, userId) as { id: number } | undefined;
      if (!habit) throw new HttpError(404, 'Bağlanacak alışkanlık bulunamadı.');
      habitId = habit.id;
    }

    const result = db
      .prepare(
        `INSERT INTO goals (user_id, title, description, icon, color, habit_id, target_date, status)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        userId,
        body.title,
        body.description ?? '',
        body.icon ?? 'target',
        body.color ?? '#3b82f6',
        habitId,
        body.targetDate ?? null,
        body.status ?? 'active'
      );

    const goalId = Number(result.lastInsertRowid);
    if (body.steps && body.steps.length > 0) {
      const insertStep = db.prepare(
        'INSERT INTO goal_steps (goal_id, title, sort_order, completed) VALUES (?, ?, ?, 0)'
      );
      body.steps.forEach((stepTitle, idx) => {
        insertStep.run(goalId, stepTitle, idx);
      });
    }

    const goal = loadGoalWithSteps(userId, goalId);
    res.status(201).json({ goal });
  })
);

router.patch(
  '/:id',
  asyncHandler((req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) throw new HttpError(400, 'Geçersiz hedef ID.');
    const body = updateGoalSchema.parse(req.body);
    const db = getDb();
    const userId = req.user!.id;

    const existing = db
      .prepare('SELECT id FROM goals WHERE id = ? AND user_id = ?')
      .get(id, userId) as { id: number } | undefined;
    if (!existing) throw new HttpError(404, 'Hedef bulunamadı.');

    const updates: string[] = [];
    const params: Array<string | number | null> = [];

    if (body.title !== undefined) {
      updates.push('title = ?');
      params.push(body.title);
    }
    if (body.description !== undefined) {
      updates.push('description = ?');
      params.push(body.description);
    }
    if (body.icon !== undefined) {
      updates.push('icon = ?');
      params.push(body.icon);
    }
    if (body.color !== undefined) {
      updates.push('color = ?');
      params.push(body.color);
    }
    if (body.habitId !== undefined) {
      if (body.habitId !== null) {
        const habit = db
          .prepare('SELECT id FROM habits WHERE id = ? AND user_id = ?')
          .get(body.habitId, userId) as { id: number } | undefined;
        if (!habit) throw new HttpError(404, 'Bağlanacak alışkanlık bulunamadı.');
      }
      updates.push('habit_id = ?');
      params.push(body.habitId);
    }
    if (body.targetDate !== undefined) {
      updates.push('target_date = ?');
      params.push(body.targetDate);
    }
    if (body.status !== undefined) {
      updates.push('status = ?');
      params.push(body.status);
    }

    if (updates.length > 0) {
      params.push(id, userId);
      db.prepare(`UPDATE goals SET ${updates.join(', ')} WHERE id = ? AND user_id = ?`).run(...params);
    }

    const goal = loadGoalWithSteps(userId, id);
    res.json({ goal });
  })
);

router.delete(
  '/:id',
  asyncHandler((req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) throw new HttpError(400, 'Geçersiz hedef ID.');
    const db = getDb();
    const result = db.prepare('DELETE FROM goals WHERE id = ? AND user_id = ?').run(id, req.user!.id);
    if (result.changes === 0) throw new HttpError(404, 'Hedef bulunamadı.');
    res.json({ ok: true, id });
  })
);

router.post(
  '/:id/steps',
  asyncHandler((req, res) => {
    const goalId = Number(req.params.id);
    if (!Number.isInteger(goalId) || goalId <= 0) throw new HttpError(400, 'Geçersiz hedef ID.');
    const body = createStepSchema.parse(req.body);
    const db = getDb();
    const userId = req.user!.id;

    const goalExists = db
      .prepare('SELECT id FROM goals WHERE id = ? AND user_id = ?')
      .get(goalId, userId) as { id: number } | undefined;
    if (!goalExists) throw new HttpError(404, 'Hedef bulunamadı.');

    const maxOrder = db
      .prepare('SELECT COALESCE(MAX(sort_order), -1) as max_ord FROM goal_steps WHERE goal_id = ?')
      .get(goalId) as { max_ord: number };

    const sortOrder = body.sortOrder ?? Number(maxOrder.max_ord) + 1;
    const result = db
      .prepare('INSERT INTO goal_steps (goal_id, title, sort_order, completed) VALUES (?, ?, ?, 0)')
      .run(goalId, body.title, sortOrder);

    const stepRow = db
      .prepare('SELECT * FROM goal_steps WHERE id = ?')
      .get(Number(result.lastInsertRowid)) as {
      id: number;
      goal_id: number;
      title: string;
      sort_order: number;
      completed: number;
      completed_at: string | null;
    };

    const goal = loadGoalWithSteps(userId, goalId);
    res.status(201).json({
      step: {
        id: Number(stepRow.id),
        goal_id: Number(stepRow.goal_id),
        title: stepRow.title,
        sort_order: Number(stepRow.sort_order),
        completed: Boolean(stepRow.completed),
        completed_at: stepRow.completed_at,
      },
      goal,
    });
  })
);

router.patch(
  '/:id/steps/:stepId',
  asyncHandler((req, res) => {
    const goalId = Number(req.params.id);
    const stepId = Number(req.params.stepId);
    if (!Number.isInteger(goalId) || goalId <= 0 || !Number.isInteger(stepId) || stepId <= 0) {
      throw new HttpError(400, 'Geçersiz hedef veya adım ID.');
    }
    const body = updateStepSchema.parse(req.body);
    const db = getDb();
    const userId = req.user!.id;

    const owns = db
      .prepare(
        `SELECT gs.id FROM goal_steps gs
         INNER JOIN goals g ON g.id = gs.goal_id
         WHERE gs.id = ? AND gs.goal_id = ? AND g.user_id = ?`
      )
      .get(stepId, goalId, userId) as { id: number } | undefined;

    if (!owns) throw new HttpError(404, 'Hedef adımı bulunamadı.');

    const updates: string[] = [];
    const params: Array<string | number | null> = [];

    if (body.title !== undefined) {
      updates.push('title = ?');
      params.push(body.title);
    }
    if (body.sortOrder !== undefined) {
      updates.push('sort_order = ?');
      params.push(body.sortOrder);
    }
    if (body.completed !== undefined) {
      updates.push('completed = ?');
      params.push(body.completed ? 1 : 0);
      updates.push('completed_at = ?');
      params.push(body.completed ? new Date().toISOString() : null);
    }

    if (updates.length > 0) {
      params.push(stepId, goalId);
      db.prepare(`UPDATE goal_steps SET ${updates.join(', ')} WHERE id = ? AND goal_id = ?`).run(...params);
    }

    const goal = loadGoalWithSteps(userId, goalId);
    const step = goal?.steps.find((s) => s.id === stepId) ?? null;
    res.json({ step, goal });
  })
);

router.delete(
  '/:id/steps/:stepId',
  asyncHandler((req, res) => {
    const goalId = Number(req.params.id);
    const stepId = Number(req.params.stepId);
    if (!Number.isInteger(goalId) || goalId <= 0 || !Number.isInteger(stepId) || stepId <= 0) {
      throw new HttpError(400, 'Geçersiz hedef veya adım ID.');
    }
    const db = getDb();
    const userId = req.user!.id;

    const owns = db
      .prepare(
        `SELECT gs.id FROM goal_steps gs
         INNER JOIN goals g ON g.id = gs.goal_id
         WHERE gs.id = ? AND gs.goal_id = ? AND g.user_id = ?`
      )
      .get(stepId, goalId, userId) as { id: number } | undefined;

    if (!owns) throw new HttpError(404, 'Hedef adımı bulunamadı.');

    db.prepare('DELETE FROM goal_steps WHERE id = ? AND goal_id = ?').run(stepId, goalId);
    const goal = loadGoalWithSteps(userId, goalId);
    res.json({ ok: true, goal });
  })
);

export default router;
