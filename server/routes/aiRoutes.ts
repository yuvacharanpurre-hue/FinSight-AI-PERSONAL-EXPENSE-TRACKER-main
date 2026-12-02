import { Router } from 'express';
import multer from 'multer';
import {
  advisorChat,
  analyzeExpenses,
  scanReceipt,
  smartAddExpense,
  suggestBudgetPlan,
} from '../controllers/aiController.js';
import { requireAuth } from '../middleware/authMiddleware.js';

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 5 * 1024 * 1024, // 5MB max
  },
});

const router = Router();

router.use(requireAuth);

router.post('/analyze', analyzeExpenses);
router.post('/add-expense', smartAddExpense);
router.post('/smart-expense', smartAddExpense);
router.post('/budget-plan', suggestBudgetPlan);
router.post('/chat', advisorChat);
router.post('/receipt-scan', upload.single('receipt'), scanReceipt);

export default router;
