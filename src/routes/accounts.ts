import express from 'express';
import { body, param, query } from 'express-validator';
import {
  getAllAccounts,
  getAccountById,
  createAccount,
  updateAccount,
  deleteAccount,
  getAccountTransactions,
  getAccountSummary
} from '../controllers/accountController';
import { handleValidationErrors } from '../middleware/validation';
import AuthMiddleware from '../middleware/auth';

const router: express.Router = express.Router();

// Apply authentication middleware to all routes
router.use(AuthMiddleware.authenticate);

/**
 * @route   GET /api/accounts
 * @desc    Get all accounts for the authenticated user
 * @access  Private
 */
router.get('/', getAllAccounts);

/**
 * @route   GET /api/accounts/summary
 * @desc    Get account summary with balance history
 * @access  Private
 */
router.get(
  '/summary',
  [
    query('period')
      .optional()
      .isNumeric()
      .withMessage('Period must be a number')
      .isInt({ min: 1, max: 365 })
      .withMessage('Period must be between 1 and 365 days')
  ],
  handleValidationErrors,
  getAccountSummary
);

/**
 * @route   GET /api/accounts/:accountId
 * @desc    Get a specific account by ID
 * @access  Private
 */
router.get(
  '/:accountId',
  [
    param('accountId')
      .isMongoId()
      .withMessage('Invalid account ID format')
  ],
  handleValidationErrors,
  getAccountById
);

/**
 * @route   POST /api/accounts
 * @desc    Create a new account
 * @access  Private
 */
router.post(
  '/',
  [
    body('name')
      .trim()
      .notEmpty()
      .withMessage('Account name is required')
      .isLength({ min: 1, max: 100 })
      .withMessage('Account name must be between 1 and 100 characters')
      .matches(/^[a-zA-Z0-9\s\-_\.]+$/)
      .withMessage('Account name can only contain letters, numbers, spaces, hyphens, underscores, and dots'),
    
    body('type')
      .isIn(['cash', 'bank', 'wallet', 'credit_card', 'other'])
      .withMessage('Account type must be one of: cash, bank, wallet, credit_card, other'),
    
    body('balance')
      .optional()
      .isNumeric()
      .withMessage('Balance must be a number')
      .isFloat({ min: 0 })
      .withMessage('Balance cannot be negative')
      .custom((value) => {
        // Check for reasonable balance limit (prevent extremely large numbers)
        if (value > 999999999.99) {
          throw new Error('Balance cannot exceed 999,999,999.99');
        }
        return true;
      })
  ],
  handleValidationErrors,
  createAccount
);

/**
 * @route   PUT /api/accounts/:accountId
 * @desc    Update an existing account
 * @access  Private
 */
router.put(
  '/:accountId',
  [
    param('accountId')
      .isMongoId()
      .withMessage('Invalid account ID format'),
    
    body('name')
      .optional()
      .trim()
      .notEmpty()
      .withMessage('Account name cannot be empty')
      .isLength({ min: 1, max: 100 })
      .withMessage('Account name must be between 1 and 100 characters')
      .matches(/^[a-zA-Z0-9\s\-_\.]+$/)
      .withMessage('Account name can only contain letters, numbers, spaces, hyphens, underscores, and dots'),
    
    body('type')
      .optional()
      .isIn(['cash', 'bank', 'wallet', 'credit_card', 'other'])
      .withMessage('Account type must be one of: cash, bank, wallet, credit_card, other'),
    
    // Note: Balance updates should happen through transactions, not direct updates
    body('balance')
      .not()
      .exists()
      .withMessage('Balance cannot be updated directly. Use transactions or transfers instead.')
  ],
  handleValidationErrors,
  updateAccount
);

/**
 * @route   DELETE /api/accounts/:accountId
 * @desc    Delete an account (with safety checks)
 * @access  Private
 */
router.delete(
  '/:accountId',
  [
    param('accountId')
      .isMongoId()
      .withMessage('Invalid account ID format')
  ],
  handleValidationErrors,
  deleteAccount
);

/**
 * @route   GET /api/accounts/:accountId/transactions
 * @desc    Get all transactions for a specific account
 * @access  Private
 */
router.get(
  '/:accountId/transactions',
  [
    param('accountId')
      .isMongoId()
      .withMessage('Invalid account ID format'),
    
    query('page')
      .optional()
      .isNumeric()
      .withMessage('Page must be a number')
      .isInt({ min: 1 })
      .withMessage('Page must be a positive integer'),
    
    query('limit')
      .optional()
      .isNumeric()
      .withMessage('Limit must be a number')
      .isInt({ min: 1, max: 100 })
      .withMessage('Limit must be between 1 and 100'),
    
    query('type')
      .optional()
      .isIn(['income', 'expense'])
      .withMessage('Type must be either income or expense'),
    
    query('startDate')
      .optional()
      .isISO8601()
      .withMessage('Start date must be a valid ISO 8601 date'),
    
    query('endDate')
      .optional()
      .isISO8601()
      .withMessage('End date must be a valid ISO 8601 date')
      .custom((endDate, { req }) => {
        if (req.query?.startDate && endDate) {
          const start = new Date(req.query.startDate as string);
          const end = new Date(endDate);
          if (end <= start) {
            throw new Error('End date must be after start date');
          }
        }
        return true;
      }),
    
    query('categoryId')
      .optional()
      .isMongoId()
      .withMessage('Category ID must be a valid MongoDB ObjectId'),
    
    query('division')
      .optional()
      .isIn(['office', 'personal'])
      .withMessage('Division must be either office or personal')
  ],
  handleValidationErrors,
  getAccountTransactions
);

export default router;