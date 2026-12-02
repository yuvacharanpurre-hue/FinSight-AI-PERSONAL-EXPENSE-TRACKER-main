import { Router } from 'express';
import {
  addExpense,
  editExpense,
  getExpenses,
  removeExpense,
} from '../controllers/expenseController.js';
import { requireAuth } from '../middleware/authMiddleware.js';

const router = Router();

router.use(requireAuth);

router.get('/', getExpenses);
router.post('/', addExpense);
router.put('/:id', editExpense);
router.delete('/:id', removeExpense);

export default router;
