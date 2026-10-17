import { Router } from 'express';
import { pool } from "../config/db.js"

const router = Router();

router.get('/', (req, res) => {
  res.json({ status: 'ok' });
});

router.get('/db', async (req, res) => {
  const result = await pool.query('SELECT NOW() AS time');
  res.json({ status: 'ok', time: result.rows[0].time });
});

export default router;