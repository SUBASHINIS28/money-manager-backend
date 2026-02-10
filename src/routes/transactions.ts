import express from 'express';
import { body, query, param } from 'express-validator';
import AuthMiddleware from '../middleware/auth';
import {
  getTransactions,
  getTransactionById,
  createTransaction,
  updateTransaction,
  deleteTransaction,
  getTransactionStatistics
} from '../controllers/transactionController';

const router: express.Router = express.Router();

// Validation rules
const createTransactionValidation = [
  body('type')
    .isIn(['income', 'expense'])
    .withMessage('Type must be either income or expense'),
  body('amount')
    .isFloat({ min: 0.01 })
    .withMessage('Amount must be a positive number greater than 0'),
  body('description')
    .optional()
    .trim()
    .isLength({ max: 200 })
    .withMessage('Description must not exceed 200 characters'),
  body('categoryId')
    .isString()
    .trim()
    .isLength({ min: 1, max: 100 })
    .withMessage('Valid category is required'),
  body('division')
    .isIn(['office', 'personal'])
    .withMessage('Division must be either office or personal'),
  body('accountId')
    .isMongoId()
    .withMessage('Valid account ID is required'),
  body('date')
    .isISO8601()
    .withMessage('Valid date is required (ISO 8601 format)')
    .custom((value) => {
      const date = new Date(value);
      const now = new Date();
      const futureLimit = new Date();
      futureLimit.setDate(now.getDate() + 30); // Allow up to 30 days in future

      if (date > futureLimit) {
        throw new Error('Transaction date cannot be more than 30 days in the future');
      }
      return true;
    })
];

const updateTransactionValidation = [
  param('transactionId')
    .isMongoId()
    .withMessage('Valid transaction ID is required'),
  body('type')
    .optional()
    .isIn(['income', 'expense'])
    .withMessage('Type must be either income or expense'),
  body('amount')
    .optional()
    .isFloat({ min: 0.01 })
    .withMessage('Amount must be a positive number greater than 0'),
  body('description')
    .optional()
    .trim()
    .isLength({ max: 200 })
    .withMessage('Description must not exceed 200 characters'),
  body('categoryId')
    .optional()
    .isString()
    .trim()
    .isLength({ min: 1, max: 100 })
    .withMessage('Valid category is required'),
  body('division')
    .optional()
    .isIn(['office', 'personal'])
    .withMessage('Division must be either office or personal'),
  body('accountId')
    .optional()
    .isMongoId()
    .withMessage('Valid account ID is required'),
  body('date')
    .optional()
    .isISO8601()
    .withMessage('Valid date is required (ISO 8601 format)')
    .custom((value) => {
      if (value) {
        const date = new Date(value);
        const now = new Date();
        const futureLimit = new Date();
        futureLimit.setDate(now.getDate() + 30);

        if (date > futureLimit) {
          throw new Error('Transaction date cannot be more than 30 days in the future');
        }
      }
      return true;
    })
];

const getTransactionsValidation = [
  query('page')
    .optional()
    .isInt({ min: 1 })
    .withMessage('Page must be a positive integer'),
  query('limit')
    .optional()
    .isInt({ min: 1, max: 100 })
    .withMessage('Limit must be between 1 and 100'),
  query('type')
    .optional()
    .isIn(['income', 'expense', 'all'])
    .withMessage('Type must be income, expense, or all'),
  query('division')
    .optional()
    .isIn(['office', 'personal', 'all'])
    .withMessage('Division must be office, personal, or all'),
  query('categoryId')
    .optional()
    .custom((value) => {
      if (value && value !== 'all' && !value.match(/^[0-9a-fA-F]{24}$/)) {
        throw new Error('Category ID must be a valid MongoDB ObjectId or "all"');
      }
      return true;
    }),
  query('accountId')
    .optional()
    .custom((value) => {
      if (value && value !== 'all' && !value.match(/^[0-9a-fA-F]{24}$/)) {
        throw new Error('Account ID must be a valid MongoDB ObjectId or "all"');
      }
      return true;
    }),
  query('dateFrom')
    .optional()
    .isISO8601()
    .withMessage('DateFrom must be a valid ISO 8601 date'),
  query('dateTo')
    .optional()
    .isISO8601()
    .withMessage('DateTo must be a valid ISO 8601 date'),
  query('search')
    .optional()
    .trim()
    .isLength({ max: 100 })
    .withMessage('Search query cannot exceed 100 characters'),
  query('sortBy')
    .optional()
    .isIn(['date', 'amount', 'description', 'createdAt'])
    .withMessage('SortBy must be one of: date, amount, description, createdAt'),
  query('sortOrder')
    .optional()
    .isIn(['asc', 'desc'])
    .withMessage('SortOrder must be asc or desc')
];

const transactionIdValidation = [
  param('transactionId')
    .isMongoId()
    .withMessage('Valid transaction ID is required')
];

const statisticsValidation = [
  query('division')
    .optional()
    .isIn(['office', 'personal', 'all'])
    .withMessage('Division must be office, personal, or all'),
  query('dateFrom')
    .optional()
    .isISO8601()
    .withMessage('DateFrom must be a valid ISO 8601 date'),
  query('dateTo')
    .optional()
    .isISO8601()
    .withMessage('DateTo must be a valid ISO 8601 date')
];

/**
 * @route   GET /api/transactions
 * @desc    Get all transactions with filters and pagination
 * @access  Private
 * @query   page?, limit?, type?, division?, categoryId?, accountId?, dateFrom?, dateTo?, search?, sortBy?, sortOrder?
 */
router.get(
  '/',
  AuthMiddleware.authenticate,
  getTransactionsValidation,
  getTransactions
);

/**
 * @route   GET /api/transactions/statistics
 * @desc    Get transaction statistics and analytics
 * @access  Private
 * @query   division?, dateFrom?, dateTo?
 */
router.get(
  '/statistics',
  AuthMiddleware.authenticate,
  statisticsValidation,
  getTransactionStatistics
);

/**
 * @route   GET /api/transactions/:transactionId
 * @desc    Get transaction by ID
 * @access  Private
 */
router.get(
  '/:transactionId',
  AuthMiddleware.authenticate,
  transactionIdValidation,
  getTransactionById
);

/**
 * @route   POST /api/transactions
 * @desc    Create a new transaction
 * @access  Private
 * @body    { type, amount, description, categoryId, division, accountId, date }
 */
router.post(
  '/',
  AuthMiddleware.authenticate,
  createTransactionValidation,
  createTransaction
);

/**
 * @route   PUT /api/transactions/:transactionId
 * @desc    Update a transaction (only if within 12-hour edit window)
 * @access  Private
 * @body    { type?, amount?, description?, categoryId?, division?, accountId?, date? }
 */
router.put(
  '/:transactionId',
  AuthMiddleware.authenticate,
  updateTransactionValidation,
  updateTransaction
);

/**
 * @route   DELETE /api/transactions/:transactionId
 * @desc    Delete a transaction (only if within 12-hour edit window)
 * @access  Private
 */
router.delete(
  '/:transactionId',
  AuthMiddleware.authenticate,
  transactionIdValidation,
  deleteTransaction
);

export default router;
