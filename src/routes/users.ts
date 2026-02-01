import express from 'express';
import UserController from '../controllers/userController';
import AuthMiddleware from '../middleware/auth';
import { body } from 'express-validator';
import { handleValidationErrors } from '../middleware/validation';

const router: express.Router = express.Router();

// Validation for account deletion
const deleteAccountValidation = [
  body('password')
    .notEmpty()
    .withMessage('Password is required to delete account'),
  
  handleValidationErrors
];

// All routes are protected (require authentication)

/**
 * @route   GET /api/users/dashboard
 * @desc    Get user dashboard data
 * @access  Private
 */
router.get('/dashboard', AuthMiddleware.authenticate, UserController.getDashboardData);

/**
 * @route   GET /api/users/stats
 * @desc    Get user statistics
 * @access  Private
 */
router.get('/stats', AuthMiddleware.authenticate, UserController.getUserStats);

/**
 * @route   DELETE /api/users/account
 * @desc    Delete user account and all data
 * @access  Private
 */
router.delete('/account', 
  AuthMiddleware.authenticate, 
  deleteAccountValidation, 
  UserController.deleteAccount
);

export default router;