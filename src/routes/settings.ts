import express from 'express';
import {
  getUserSettings,
  updateUserSettings,
  updateUserProfile,
  updateNotificationPreferences
} from '../controllers/settingsController';
import AuthMiddleware from '../middleware/auth';

const router: express.Router = express.Router();

/**
 * @route   GET /api/settings
 * @desc    Get current user settings and profile
 * @access  Private
 */
router.get('/', AuthMiddleware.authenticate, getUserSettings);

/**
 * @route   PUT /api/settings
 * @desc    Update user settings (theme, currency, etc.)
 * @access  Private
 * @body    { settings: { theme: string, currency: string, notifications: object, privacy: object } }
 */
router.put('/', AuthMiddleware.authenticate, updateUserSettings);

/**
 * @route   PUT /api/settings/profile
 * @desc    Update user profile information
 * @access  Private
 * @body    { firstName: string, lastName: string, phone?: string, location?: string, bio?: string }
 */
router.put('/profile', AuthMiddleware.authenticate, updateUserProfile);

/**
 * @route   PUT /api/settings/notifications
 * @desc    Update notification preferences
 * @access  Private
 * @body    { notifications: { email: boolean, push: boolean, transactions: boolean, reports: boolean } }
 */
router.put('/notifications', AuthMiddleware.authenticate, updateNotificationPreferences);

export default router;