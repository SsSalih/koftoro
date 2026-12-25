import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { openDatabase, setDbForTests, closeDb } from '../src/db/database.js';
import type { Express } from 'express';

describe('Koftoro Backend API', () => {
  let app: Express;

  beforeEach(() => {
    const db = openDatabase(':memory:');
    setDbForTests(db, ':memory:');
    app = createApp({ clientDist: '/non-existent-dist' });
  });

  afterEach(() => {
    closeDb();
  });

  async function registerUser(
    email: string,
    username: string,
    password = 'password123',
    displayName?: string
  ) {
    const res = await request(app)
      .post('/api/auth/register')
      .send({ email, username, password, displayName });
    expect(res.status).toBe(201);
    expect(res.body.token).toBeTruthy();
    expect(res.body.user.email).toBe(email.toLowerCase());
    return res.body as { token: string; user: { id: number; email: string; username: string; displayName: string; onboardingCompleted: boolean } };
  }

  it('GET /api/health returns healthy response', async () => {
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body.ok).toBe(true);
    expect(res.body.app).toBe('koftoro');
    expect(res.body.version).toBe('1.0.0');
    expect(typeof res.body.time).toBe('string');
  });

  it('handles register, login (email/username), me, settings, and password change', async () => {
    const reg = await registerUser('ahmet@example.com', 'ahmet', 'secret123', 'Ahmet');
    expect(reg.user.onboardingCompleted).toBe(false);

    // Duplicate email rejected
    const dup = await request(app)
      .post('/api/auth/register')
      .send({ email: 'ahmet@example.com', username: 'ahmet2', password: 'secret123' });
    expect(dup.status).toBe(409);

    // Login with username
    const loginUser = await request(app)
      .post('/api/auth/login')
      .send({ identifier: 'ahmet', password: 'secret123' });
    expect(loginUser.status).toBe(200);
    expect(loginUser.body.token).toBeTruthy();

    // Wrong password rejected
    const badLogin = await request(app)
      .post('/api/auth/login')
      .send({ identifier: 'ahmet@example.com', password: 'wrong' });
    expect(badLogin.status).toBe(401);

    // /me requires auth
    const unauth = await request(app).get('/api/auth/me');
    expect(unauth.status).toBe(401);

    const me = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${reg.token}`);
    expect(me.status).toBe(200);
    expect(me.body.user.username).toBe('ahmet');

    // Update settings
    const settings = await request(app)
      .patch('/api/auth/settings')
      .set('Authorization', `Bearer ${reg.token}`)
      .send({ displayName: 'Ahmet Kaya', weekStartDay: 0, timezone: 'Europe/Istanbul', onboardingCompleted: true });
    expect(settings.status).toBe(200);
    expect(settings.body.user.displayName).toBe('Ahmet Kaya');
    expect(settings.body.user.weekStartDay).toBe(0);
    expect(settings.body.user.onboardingCompleted).toBe(true);

    // Change password
    const badPwd = await request(app)
      .post('/api/auth/password')
      .set('Authorization', `Bearer ${reg.token}`)
      .send({ currentPassword: 'nope', newPassword: 'newpassword123' });
    expect(badPwd.status).toBe(401);

    const okPwd = await request(app)
      .post('/api/auth/password')
      .set('Authorization', `Bearer ${reg.token}`)
      .send({ currentPassword: 'secret123', newPassword: 'newpassword123' });
    expect(okPwd.status).toBe(200);

    const loginNew = await request(app)
      .post('/api/auth/login')
      .send({ identifier: 'ahmet@example.com', password: 'newpassword123' });
    expect(loginNew.status).toBe(200);
  });

  it('supports onboarding, habits CRUD, archive, and strict multi-user isolation', async () => {
    const u1 = await registerUser('u1@example.com', 'userone');
    const u2 = await registerUser('u2@example.com', 'usertwo');

    const onboard = await request(app)
      .post('/api/habits/onboarding')
      .set('Authorization', `Bearer ${u1.token}`)
      .send({
        habits: [
          {
            name: 'Su iç',
            subtitle: 'Günde 8 bardak',
            kind: 'more',
            trackingType: 'steps',
            targetValue: 8,
            unit: 'bardak',
            icon: 'droplets',
            color: '#06b6d4',
            scheduleType: 'daily',
            scheduledTime: '09:00',
            reminderEnabled: true,
            reminderTime: '09:00',
            priority: 'high',
            startDate: '2026-12-01',
          },
          {
            name: 'Sigara',
            subtitle: 'Günde en fazla 2',
            kind: 'less',
            trackingType: 'steps',
            targetValue: 2,
            unit: 'adet',
            icon: 'ban',
            color: '#f97316',
            scheduleType: 'daily',
            scheduleConfig: { period: 'daily' },
            unitCost: 4,
            baselinePerPeriod: 10,
            currency: '₺',
            startDate: '2026-12-01',
          },
        ],
      });

    expect(onboard.status).toBe(201);
    expect(onboard.body.habits).toHaveLength(2);
    expect(onboard.body.user.onboardingCompleted).toBe(true);
    const waterId = onboard.body.habits[0].id;

    // User 2 cannot see or modify User 1's habits
    const u2List = await request(app)
      .get('/api/habits')
      .set('Authorization', `Bearer ${u2.token}`);
    expect(u2List.status).toBe(200);
    expect(u2List.body.habits).toHaveLength(0);

    const u2Patch = await request(app)
      .patch(`/api/habits/${waterId}`)
      .set('Authorization', `Bearer ${u2.token}`)
      .send({ name: 'Hacked' });
    expect(u2Patch.status).toBe(404);

    const u2Log = await request(app)
      .put('/api/logs')
      .set('Authorization', `Bearer ${u2.token}`)
      .send({ habitId: waterId, date: '2026-12-20', value: 5 });
    expect(u2Log.status).toBe(404);

    // Archive habit
    const archiveRes = await request(app)
      .delete(`/api/habits/${waterId}?archive=true`)
      .set('Authorization', `Bearer ${u1.token}`);
    expect(archiveRes.status).toBe(200);
    expect(archiveRes.body.archived).toBe(true);

    const activeList = await request(app)
      .get('/api/habits')
      .set('Authorization', `Bearer ${u1.token}`);
    expect(activeList.body.habits).toHaveLength(1);

    const allList = await request(app)
      .get('/api/habits?includeArchived=true')
      .set('Authorization', `Bearer ${u1.token}`);
    expect(allList.body.habits).toHaveLength(2);
  });

  it('supports today, log put/increment with floor 0, limit warnings, reports, and coach', async () => {
    const user = await registerUser('runner@example.com', 'runner');
    const hMore = await request(app)
      .post('/api/habits')
      .set('Authorization', `Bearer ${user.token}`)
      .send({
        name: 'Egzersiz',
        kind: 'more',
        trackingType: 'measured',
        targetValue: 30,
        unit: 'dk',
        priority: 'high',
        startDate: '2026-12-10',
        reminderEnabled: true,
        reminderTime: '08:00',
      });
    const hLess = await request(app)
      .post('/api/habits')
      .set('Authorization', `Bearer ${user.token}`)
      .send({
        name: 'Şekerli içecek',
        kind: 'less',
        trackingType: 'steps',
        targetValue: 1,
        unit: 'bardak',
        scheduleConfig: { period: 'daily' },
        unitCost: 30,
        baselinePerPeriod: 3,
        currency: '₺',
        startDate: '2026-12-10',
      });

    const moreId = hMore.body.habit.id;
    const lessId = hLess.body.habit.id;

    // Partial credit put
    const put1 = await request(app)
      .put('/api/logs')
      .set('Authorization', `Bearer ${user.token}`)
      .send({ habitId: moreId, date: '2026-12-12', value: 15, note: 'Yarım koşu' });
    expect(put1.status).toBe(200);
    expect(put1.body.log.value).toBe(15);
    expect(put1.body.todaySummary).toBeTruthy();
    expect(Array.isArray(put1.body.newlyUnlockedBadges)).toBe(true);

    // Increment positive & negative (floored at 0)
    const inc1 = await request(app)
      .post('/api/logs/increment')
      .set('Authorization', `Bearer ${user.token}`)
      .send({ habitId: moreId, date: '2026-12-12', delta: 15 });
    expect(inc1.status).toBe(200);
    expect(inc1.body.log.value).toBe(30);

    const incFloor = await request(app)
      .post('/api/logs/increment')
      .set('Authorization', `Bearer ${user.token}`)
      .send({ habitId: lessId, date: '2026-12-12', delta: -5 });
    expect(incFloor.status).toBe(200);
    expect(incFloor.body.log.value).toBe(0);

    // Cross limit to trigger warning notification
    const overLimit = await request(app)
      .put('/api/logs')
      .set('Authorization', `Bearer ${user.token}`)
      .send({ habitId: lessId, date: '2026-12-12', value: 2 });
    expect(overLimit.status).toBe(200);

    const todayRes = await request(app)
      .get('/api/today?date=2026-12-12')
      .set('Authorization', `Bearer ${user.token}`);
    expect(todayRes.status).toBe(200);
    expect(todayRes.body.roadHabits).toHaveLength(1);
    expect(todayRes.body.limitHabits).toHaveLength(1);
    expect(todayRes.body.limitHabits[0].periodUsage.status).toBe('slight_over');
    expect(todayRes.body.weekStrip).toHaveLength(7);

    const reportsRes = await request(app)
      .get('/api/reports?range=30d&date=2026-12-12')
      .set('Authorization', `Bearer ${user.token}`);
    expect(reportsRes.status).toBe(200);
    expect(Array.isArray(reportsRes.body.trendSeries)).toBe(true);
    expect(reportsRes.body.trendSeries).toHaveLength(30);
    expect(reportsRes.body.weekdayAverages).toHaveLength(7);
    expect(reportsRes.body.yearHeatmap).toHaveLength(365);
    expect(Array.isArray(reportsRes.body.badges)).toBe(true);
    expect(reportsRes.body.records).toBeTruthy();

    const coachRes = await request(app)
      .get('/api/coach?date=2026-12-12')
      .set('Authorization', `Bearer ${user.token}`);
    expect(coachRes.status).toBe(200);
    expect(typeof coachRes.body.weeklySummaryText).toBe('string');
    expect(Array.isArray(coachRes.body.insights)).toBe(true);
  });

  it('supports pauses, challenges + checkin, and goals + steps CRUD', async () => {
    const user = await registerUser('pro@example.com', 'prouser');
    const habitRes = await request(app)
      .post('/api/habits')
      .set('Authorization', `Bearer ${user.token}`)
      .send({ name: 'Kitap oku', kind: 'more', startDate: '2026-12-01' });
    const habitId = habitRes.body.habit.id;

    // Pauses
    const pauseCreate = await request(app)
      .post('/api/pauses')
      .set('Authorization', `Bearer ${user.token}`)
      .send({ startDate: '2026-12-20', endDate: '2026-12-22', reason: 'Tatil' });
    expect(pauseCreate.status).toBe(201);
    const pauseId = pauseCreate.body.pause.id;

    const todayPaused = await request(app)
      .get('/api/today?date=2026-12-21')
      .set('Authorization', `Bearer ${user.token}`);
    expect(todayPaused.status).toBe(200);
    expect(todayPaused.body.isPaused).toBe(true);

    const delPause = await request(app)
      .delete(`/api/pauses/${pauseId}`)
      .set('Authorization', `Bearer ${user.token}`);
    expect(delPause.status).toBe(200);

    // Challenges
    const chRes = await request(app)
      .post('/api/challenges')
      .set('Authorization', `Bearer ${user.token}`)
      .send({ title: '21 Gün Kitap', habitId, startDate: '2026-12-01', durationDays: 21, targetDays: 2 });
    expect(chRes.status).toBe(201);
    const chId = chRes.body.challenge.id;

    const ck1 = await request(app)
      .post(`/api/challenges/${chId}/checkin`)
      .set('Authorization', `Bearer ${user.token}`)
      .send({ date: '2026-12-01', completed: true });
    expect(ck1.status).toBe(200);
    expect(ck1.body.challenge.completedCount).toBe(1);

    const ck2 = await request(app)
      .post(`/api/challenges/${chId}/checkin`)
      .set('Authorization', `Bearer ${user.token}`)
      .send({ date: '2026-12-02', completed: true });
    expect(ck2.status).toBe(200);
    expect(ck2.body.challenge.status).toBe('completed');

    // Goals & Steps
    const goalRes = await request(app)
      .post('/api/goals')
      .set('Authorization', `Bearer ${user.token}`)
      .send({ title: 'Ayda 3 kitap', habitId, steps: ['1. kitap'] });
    expect(goalRes.status).toBe(201);
    const goalId = goalRes.body.goal.id;
    expect(goalRes.body.goal.steps).toHaveLength(1);

    const addStep = await request(app)
      .post(`/api/goals/${goalId}/steps`)
      .set('Authorization', `Bearer ${user.token}`)
      .send({ title: '2. kitap' });
    expect(addStep.status).toBe(201);
    const stepId = addStep.body.step.id;

    const toggleStep = await request(app)
      .patch(`/api/goals/${goalId}/steps/${stepId}`)
      .set('Authorization', `Bearer ${user.token}`)
      .send({ completed: true });
    expect(toggleStep.status).toBe(200);
    expect(toggleStep.body.step.completed).toBe(true);
    expect(toggleStep.body.goal.progressPercent).toBe(50);

    const delStep = await request(app)
      .delete(`/api/goals/${goalId}/steps/${stepId}`)
      .set('Authorization', `Bearer ${user.token}`);
    expect(delStep.status).toBe(200);
    expect(delStep.body.goal.totalStepsCount).toBe(1);
  });

  it('filters notification schedule to only due, uncompleted, unpaused habits and handles read/delete', async () => {
    const user = await registerUser('notif@example.com', 'notifuser');
    const hRes = await request(app)
      .post('/api/habits')
      .set('Authorization', `Bearer ${user.token}`)
      .send({
        name: 'Sabah Meditasyonu',
        kind: 'more',
        scheduleType: 'daily',
        reminderEnabled: true,
        reminderTime: '23:59',
        startDate: '2026-12-01',
      });
    const habitId = hRes.body.habit.id;

    // Schedule for 3 days starting on a future date
    const sched1 = await request(app)
      .get('/api/notifications/schedule?days=3&date=2026-12-26')
      .set('Authorization', `Bearer ${user.token}`);
    expect(sched1.status).toBe(200);
    expect(sched1.body.reminders).toHaveLength(3);

    // Complete day 1 and pause day 2
    await request(app)
      .put('/api/logs')
      .set('Authorization', `Bearer ${user.token}`)
      .send({ habitId, date: '2026-12-26', value: 1 });
    await request(app)
      .post('/api/pauses')
      .set('Authorization', `Bearer ${user.token}`)
      .send({ habitId, startDate: '2026-12-27', endDate: '2026-12-27', reason: 'Dinlenme' });

    const sched2 = await request(app)
      .get('/api/notifications/schedule?days=3&date=2026-12-26')
      .set('Authorization', `Bearer ${user.token}`);
    expect(sched2.status).toBe(200);
    expect(sched2.body.reminders).toHaveLength(1);
    expect(sched2.body.reminders[0].date).toBe('2026-12-28');

    // Notifications list & read-all
    const notifs = await request(app)
      .get('/api/notifications')
      .set('Authorization', `Bearer ${user.token}`);
    expect(notifs.status).toBe(200);
    expect(typeof notifs.body.unreadCount).toBe('number');

    const readAll = await request(app)
      .post('/api/notifications/read-all')
      .set('Authorization', `Bearer ${user.token}`);
    expect(readAll.status).toBe(200);
    expect(readAll.body.unreadCount).toBe(0);
  });

  it('exports JSON & CSV backups and imports JSON backup cleanly', async () => {
    const u1 = await registerUser('exp@example.com', 'exporter');
    const h = await request(app)
      .post('/api/habits')
      .set('Authorization', `Bearer ${u1.token}`)
      .send({ name: 'Yürüyüş', kind: 'more', startDate: '2026-12-10', unit: 'dk', targetValue: 20 });
    await request(app)
      .put('/api/logs')
      .set('Authorization', `Bearer ${u1.token}`)
      .send({ habitId: h.body.habit.id, date: '2026-12-15', value: 20, note: 'Park turu' });
    await request(app)
      .post('/api/goals')
      .set('Authorization', `Bearer ${u1.token}`)
      .send({ title: 'Sağlıklı Yaşam', steps: ['Adım 1'] });

    const expJson = await request(app)
      .get('/api/backup/export.json')
      .set('Authorization', `Bearer ${u1.token}`);
    expect(expJson.status).toBe(200);
    const backup = JSON.parse(expJson.text);
    expect(backup.app).toBe('koftoro');
    expect(backup.data.habits).toHaveLength(1);
    expect(backup.data.habitLogs).toHaveLength(1);
    expect(backup.data.goals).toHaveLength(1);

    const expCsv = await request(app)
      .get('/api/backup/export.csv')
      .set('Authorization', `Bearer ${u1.token}`);
    expect(expCsv.status).toBe(200);
    expect(expCsv.text).toContain('Yürüyüş');
    expect(expCsv.text).toContain('Park turu');

    // Import into second user
    const u2 = await registerUser('imp@example.com', 'importer');
    const imp = await request(app)
      .post('/api/backup/import')
      .set('Authorization', `Bearer ${u2.token}`)
      .send({ mode: 'replace', data: backup.data });
    expect(imp.status).toBe(200);
    expect(imp.body.imported.habits).toBe(1);
    expect(imp.body.imported.habitLogs).toBe(1);
    expect(imp.body.imported.goals).toBe(1);

    const u2Habits = await request(app)
      .get('/api/habits')
      .set('Authorization', `Bearer ${u2.token}`);
    expect(u2Habits.body.habits).toHaveLength(1);
    expect(u2Habits.body.habits[0].name).toBe('Yürüyüş');
  });

  it('sets security headers, blocks scanner probes, and enforces login rate limits', async () => {
    const securedApp = createApp({ enableRateLimit: true });

    const health = await request(securedApp).get('/api/health');
    expect(health.status).toBe(200);
    expect(health.headers['x-content-type-options']).toBe('nosniff');
    expect(health.headers['x-frame-options']).toBe('DENY');
    expect(health.headers['x-powered-by']).toBeUndefined();

    for (const probe of ['/.env', '/.git/config', '/wp-login.php']) {
      const res = await request(securedApp).get(probe);
      expect(res.status).toBe(404);
    }

    let lastStatus = 0;
    for (let i = 0; i < 16; i += 1) {
      const res = await request(securedApp)
        .post('/api/auth/login')
        .send({ identifier: 'nobody@example.com', password: 'wrongpassword' });
      lastStatus = res.status;
    }
    expect(lastStatus).toBe(429);
  });
});
