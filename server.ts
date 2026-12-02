import 'dotenv/config';
import express from 'express';
import path from 'path';
import multer from 'multer';
import { createServer as createViteServer } from 'vite';
import authRoutes from './server/routes/authRoutes.js';
import expenseRoutes from './server/routes/expenseRoutes.js';
import statsRoutes from './server/routes/statsRoutes.js';
import aiRoutes from './server/routes/aiRoutes.js';
import { errorHandler, requireAuth } from './server/middleware/authMiddleware.js';
import { getBudget, getNotifications, updateBudget } from './server/controllers/statsController.js';
import { scanReceipt } from './server/controllers/aiController.js';

const PORT = 3000;
const receiptUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
});

async function startServer(): Promise<void> {
  const app = express();

  app.use(express.json({ limit: '10mb' }));
  app.use(express.urlencoded({ extended: true, limit: '10mb' }));

  // API Routes
  app.use('/api/auth', authRoutes);
  app.use('/api/expenses', expenseRoutes);
  app.use('/api/stats', statsRoutes);
  app.use('/api/analytics', statsRoutes);
  app.use('/api/ai', aiRoutes);

  // Direct convenience routes matching specification
  app.get('/api/budget', requireAuth, getBudget);
  app.put('/api/budget', requireAuth, updateBudget);
  app.get('/api/notifications', requireAuth, getNotifications);
  app.post('/api/receipt/upload', requireAuth, receiptUpload.single('receipt'), scanReceipt);

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  // Error handler for API routes
  app.use('/api', errorHandler);

  // Vite dev middleware vs static production serving
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Finora server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
