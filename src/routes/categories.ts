import express from 'express';
import { body, param, query } from 'express-validator';
import {
  getCategories,
  getCategoryById,
  createCategory,
  updateCategory,
  deleteCategory,
  getCategoryStats,
  getCategoryBreakdown,
  getCategoryTrends,
  getDivisionComparison
} from '../controllers/categoryController';
import { handleValidationErrors } from '../middleware/validation';
import AuthMiddleware from '../middleware/auth';

const router = express.Router();

// Apply authentication middleware to all routes
router.use(AuthMiddleware.authenticate);

// Validation rules
const categoryIdValidation = [
  param('id')
    .isMongoId()
    .withMessage('Valid category ID is required')
];

const createCategoryValidation = [
  body('name')
    .trim()
    .isLength({ min: 1, max: 50 })
    .withMessage('Category name must be 1-50 characters long'),
  body('description')
    .optional()
    .trim()
    .isLength({ max: 200 })
    .withMessage('Description must not exceed 200 characters'),
  body('color')
    .optional()
    .matches(/^#([A-Fa-f0-9]{6}|[A-Fa-f0-9]{3})$/)
    .withMessage('Color must be a valid hex color code'),
  body('division')
    .isIn(['Office', 'Personal', 'Both'])
    .withMessage('Division must be Office, Personal, or Both'),
  body('type')
    .isIn(['income', 'expense', 'both'])
    .withMessage('Type must be income, expense, or both'),
  body('isActive')
    .optional()
    .isBoolean()
    .withMessage('isActive must be a boolean')
];

const updateCategoryValidation = [
  ...categoryIdValidation,
  body('name')
    .optional()
    .trim()
    .isLength({ min: 1, max: 50 })
    .withMessage('Category name must be 1-50 characters long'),
  body('description')
    .optional()
    .trim()
    .isLength({ max: 200 })
    .withMessage('Description must not exceed 200 characters'),
  body('color')
    .optional()
    .matches(/^#([A-Fa-f0-9]{6}|[A-Fa-f0-9]{3})$/)
    .withMessage('Color must be a valid hex color code'),
  body('division')
    .optional()
    .isIn(['Office', 'Personal', 'Both'])
    .withMessage('Division must be Office, Personal, or Both'),
  body('type')
    .optional()
    .isIn(['income', 'expense', 'both'])
    .withMessage('Type must be income, expense, or both'),
  body('isActive')
    .optional()
    .isBoolean()
    .withMessage('isActive must be a boolean')
];

const getCategoriesValidation = [
  query('division')
    .optional()
    .isIn(['Office', 'Personal', 'Both'])
    .withMessage('Division must be Office, Personal, or Both'),
  query('type')
    .optional()
    .isIn(['income', 'expense', 'both'])
    .withMessage('Type must be income, expense, or both'),
  query('isActive')
    .optional()
    .isBoolean()
    .withMessage('isActive must be a boolean'),
  query('search')
    .optional()
    .trim()
    .isLength({ min: 1, max: 50 })
    .withMessage('Search term must be 1-50 characters long')
];

// Routes

/**
 * @route   GET /api/categories
 * @desc    Get all categories with optional filtering
 * @access  Private
 */
router.get(
  '/',
  getCategoriesValidation,
  handleValidationErrors,
  getCategories
);

/**
 * @route   POST /api/categories
 * @desc    Create a new category
 * @access  Private
 */
router.post(
  '/',
  createCategoryValidation,
  handleValidationErrors,
  createCategory
);

/**
 * @route   GET /api/categories/stats
 * @desc    Get category statistics
 * @access  Private
 */
router.get('/stats', getCategoryStats);

/**
 * @route   GET /api/categories/breakdown
 * @desc    Get category spending breakdown
 * @access  Private
 */
router.get('/breakdown', getCategoryBreakdown);

/**
 * @route   GET /api/categories/trends
 * @desc    Get category trends over time
 * @access  Private
 */
router.get('/trends', getCategoryTrends);

/**
 * @route   GET /api/categories/division-comparison
 * @desc    Get division comparison analytics
 * @access  Private
 */
router.get('/division-comparison', getDivisionComparison);

/**
 * @route   GET /api/categories/:id
 * @desc    Get category by ID
 * @access  Private
 */
router.get(
  '/:id',
  categoryIdValidation,
  handleValidationErrors,
  getCategoryById
);

/**
 * @route   PUT /api/categories/:id
 * @desc    Update category
 * @access  Private
 */
router.put(
  '/:id',
  updateCategoryValidation,
  handleValidationErrors,
  updateCategory
);

/**
 * @route   DELETE /api/categories/:id
 * @desc    Delete category (soft delete)
 * @access  Private
 */
router.delete(
  '/:id',
  categoryIdValidation,
  handleValidationErrors,
  deleteCategory
);

export default router;