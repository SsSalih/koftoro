import { Router } from 'express';

const router = Router();

router.get('/', (_req, res) => {
  res.json({
    ok: true,
    app: 'koftoro',
    version: '1.0.0',
    time: new Date().toISOString(),
  });
});

export default router;
