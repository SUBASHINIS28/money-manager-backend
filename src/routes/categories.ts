import express from 'express';
import { param, query } from 'express-validator';
import {
  getCategories,
  getCategoryById,
  seedDefaultCategories
} from '../controllers/categoryController';

const router: express.Router = express.Router();

// Validation rules
const categoryIdValidation = [
  param('categoryId')
    .isMongoId()
    .withMessage('Valid category ID is required')
];

const getCategoriesValidation = [
  query('type')
    .optional()
    .isIn(['income', 'expense', 'both', 'all'])
    .withMessage('Type must be income, expense, both, or all')
];

/**
 * @route   GET /api/categories
 * @desc    Get all categories with optional type filter
 * @access  Public
 * @query   type? (income|expense|both|all)
 */
router.get(
  '/',
  getCategoriesValidation,
  getCategories
);

/**
 * @route   POST /api/categories/seed
 * @desc    Seed default categories (one-time operation)
 * @access  Public (should be protected in production)
 */
router.post(
  '/seed',
  seedDefaultCategories
);

/**
 * @route   GET /api/categories/:categoryId
 * @desc    Get category by ID
 * @access  Public
 */
router.get(
  '/:categoryId',
  categoryIdValidation,
  getCategoryById
);

export default router;