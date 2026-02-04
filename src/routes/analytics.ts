import { Router } from 'express';
import AuthMiddleware from '../middleware/auth';
import {
  getDashboardData,
  getTrendAnalysis,
  getCategoryAnalysis,
  getAccountAnalysis,
  getMonthlyReport
} from '../controllers/analyticsController';

const router: Router = Router();

// All analytics routes require authentication
router.use(AuthMiddleware.authenticate);

/**
 * @route   GET /api/analytics/dashboard
 * @desc    Get dashboard analytics data with period filtering
 * @access  Private
 * @query   period: 'week' | 'month' | 'year'
 */
router.get('/dashboard', getDashboardData);

/**
 * @route   GET /api/analytics/trends
 * @desc    Get trend analysis for income/expense over time
 * @access  Private
 * @query   period: 'week' | 'month' | 'year', months: number
 */
router.get('/trends', getTrendAnalysis);

/**
 * @route   GET /api/analytics/categories
 * @desc    Get category-wise analytics and breakdown
 * @access  Private
 * @query   period: 'week' | 'month' | 'year', division: 'office' | 'personal' | 'all'
 */
router.get('/categories', getCategoryAnalysis);

/**
 * @route   GET /api/analytics/accounts
 * @desc    Get account-wise analytics and balance analysis
 * @access  Private
 */
router.get('/accounts', getAccountAnalysis);

/**
 * @route   GET /api/analytics/monthly
 * @desc    Get detailed monthly report with daily breakdown
 * @access  Private
 * @query   year: number, month: number (1-12)
 */
router.get('/monthly', getMonthlyReport);

export default router;