import express from 'express';
import {
  getCategories,
  getCategoryById,
  createCategory,
  updateCategory,
  deleteCategory,
  getCategoryStats
} from '../controllers/categoryController';
import AuthMiddleware from '../middleware/auth';
import {
  validateCreateCategory,
  validateUpdateCategory,
  validateCategoryId
} from '../middleware/categoryValidation';

const router = express.Router();

// Apply authentication middleware to all routes
router.use(AuthMiddleware.authenticate);

// GET /api/categories - Get all categories for user
router.get('/', getCategories);

// GET /api/categories/stats - Get category statistics
router.get('/stats', getCategoryStats);

// GET /api/categories/:id - Get category by ID
router.get('/:id', validateCategoryId, getCategoryById);

// POST /api/categories - Create new category
router.post('/', validateCreateCategory, createCategory);

// PUT /api/categories/:id - Update category
router.put('/:id', validateUpdateCategory, updateCategory);

// DELETE /api/categories/:id - Delete category (soft delete)
router.delete('/:id', validateCategoryId, deleteCategory);

export default router;