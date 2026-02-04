import express from 'express';
import authRoutes from './auth';
import userRoutes from './users';
import settingsRoutes from './settings';
import accountRoutes from './accounts';
import transferRoutes from './transfers';
import transactionRoutes from './transactions';
import categoryRoutes from './categories';
import analyticsRoutes from './analytics';

const router: express.Router = express.Router();

// API Health check
router.get('/health', (req, res) => {
  res.status(200).json({
    success: true,
    message: 'Money Manager Backend API is healthy!',
    timestamp: new Date().toISOString(),
    environment: process.env.NODE_ENV || 'development',
    version: '1.0.0'
  });
});

// API Info endpoint
router.get('/', (req, res) => {
  res.status(200).json({
    success: true,
    message: 'Welcome to Money Manager API',
    version: '1.0.0',
    endpoints: {
      auth: '/api/auth',
      users: '/api/users',
      settings: '/api/settings',
      accounts: '/api/accounts',
      transfers: '/api/transfers',
      transactions: '/api/transactions',
      categories: '/api/categories',
      analytics: '/api/analytics',
      health: '/api/health'
    },
    documentation: 'https://github.com/your-repo/money-manager/docs'
  });
});

// Mount route modules
router.use('/auth', authRoutes);
router.use('/users', userRoutes);
router.use('/settings', settingsRoutes);
router.use('/accounts', accountRoutes);
router.use('/transfers', transferRoutes);
router.use('/transactions', transactionRoutes);
router.use('/categories', categoryRoutes);
router.use('/analytics', analyticsRoutes);

export default router;