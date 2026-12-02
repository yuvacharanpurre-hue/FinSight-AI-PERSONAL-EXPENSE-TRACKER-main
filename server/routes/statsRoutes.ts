import { Router } from 'express';
import {
  getBudget,
  getCategoryStats,
  getMonthlyStats,
  getNotifications,
  updateBudget,
} from '../controllers/statsController.js';
import { requireAuth } from '../middleware/authMiddleware.js';

const router = Router();

router.use(requireAuth);

router.get('/monthly', getMonthlyStats);
router.get('/categories', getCategoryStats);
router.get('/budget', getBudget);
router.put('/budget', updateBudget);
router.get('/notifications', getNotifications);

export default router;
