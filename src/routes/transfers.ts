import express from 'express';
import { body, param, query } from 'express-validator';
import {
  getAllTransfers,
  getTransferById,
  createTransfer,
  reverseTransfer,
  deleteTransfer,
  getTransferStatistics
} from '../controllers/transferController';
import { handleValidationErrors } from '../middleware/validation';
import AuthMiddleware from '../middleware/auth';

const router: express.Router = express.Router();

// Apply authentication middleware to all routes
router.use(AuthMiddleware.authenticate);

/**
 * @route   GET /api/transfers
 * @desc    Get all transfers for the authenticated user
 * @access  Private
 */
router.get(
  '/',
  [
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
    
    query('accountId')
      .optional()
      .isMongoId()
      .withMessage('Account ID must be a valid MongoDB ObjectId')
  ],
  handleValidationErrors,
  getAllTransfers
);

/**
 * @route   GET /api/transfers/statistics
 * @desc    Get transfer statistics
 * @access  Private
 */
router.get(
  '/statistics',
  [
    query('period')
      .optional()
      .isNumeric()
      .withMessage('Period must be a number')
      .isInt({ min: 1, max: 365 })
      .withMessage('Period must be between 1 and 365 days')
  ],
  handleValidationErrors,
  getTransferStatistics
);

/**
 * @route   GET /api/transfers/:transferId
 * @desc    Get a specific transfer by ID
 * @access  Private
 */
router.get(
  '/:transferId',
  [
    param('transferId')
      .isMongoId()
      .withMessage('Invalid transfer ID format')
  ],
  handleValidationErrors,
  getTransferById
);

/**
 * @route   POST /api/transfers
 * @desc    Create a new money transfer
 * @access  Private
 */
router.post(
  '/',
  [
    body('fromAccountId')
      .notEmpty()
      .withMessage('Source account ID is required')
      .isMongoId()
      .withMessage('Source account ID must be a valid MongoDB ObjectId'),
    
    body('toAccountId')
      .notEmpty()
      .withMessage('Destination account ID is required')
      .isMongoId()
      .withMessage('Destination account ID must be a valid MongoDB ObjectId')
      .custom((toAccountId, { req }) => {
        if (req.body.fromAccountId === toAccountId) {
          throw new Error('Source and destination accounts cannot be the same');
        }
        return true;
      }),
    
    body('amount')
      .notEmpty()
      .withMessage('Transfer amount is required')
      .isNumeric()
      .withMessage('Amount must be a number')
      .isFloat({ min: 0.01 })
      .withMessage('Amount must be greater than 0')
      .custom((value) => {
        // Check for reasonable amount limit
        if (value > 999999999.99) {
          throw new Error('Transfer amount cannot exceed 999,999,999.99');
        }
        // Check for valid decimal places (max 2)
        if (!/^\d+(\.\d{1,2})?$/.test(value.toString())) {
          throw new Error('Amount can have maximum 2 decimal places');
        }
        return true;
      }),
    
    body('description')
      .optional()
      .trim()
      .isLength({ max: 200 })
      .withMessage('Description cannot be more than 200 characters')
      .escape(), // Sanitize HTML entities
    
    body('date')
      .optional()
      .isISO8601()
      .withMessage('Date must be a valid ISO 8601 date')
      .custom((date) => {
        const transferDate = new Date(date);
        const now = new Date();
        const oneYearAgo = new Date();
        oneYearAgo.setFullYear(now.getFullYear() - 1);
        
        if (transferDate > now) {
          throw new Error('Transfer date cannot be in the future');
        }
        
        if (transferDate < oneYearAgo) {
          throw new Error('Transfer date cannot be more than 1 year ago');
        }
        
        return true;
      })
  ],
  handleValidationErrors,
  createTransfer
);

/**
 * @route   POST /api/transfers/:transferId/reverse
 * @desc    Reverse a transfer (within 24 hours)
 * @access  Private
 */
router.post(
  '/:transferId/reverse',
  [
    param('transferId')
      .isMongoId()
      .withMessage('Invalid transfer ID format'),
    
    body('reason')
      .optional()
      .trim()
      .isLength({ max: 200 })
      .withMessage('Reason cannot be more than 200 characters')
      .escape() // Sanitize HTML entities
  ],
  handleValidationErrors,
  reverseTransfer
);

/**
 * @route   DELETE /api/transfers/:transferId
 * @desc    Delete a transfer (only if within 1 hour)
 * @access  Private
 */
router.delete(
  '/:transferId',
  [
    param('transferId')
      .isMongoId()
      .withMessage('Invalid transfer ID format')
  ],
  handleValidationErrors,
  deleteTransfer
);

export default router;