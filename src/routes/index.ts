import express from 'express';
import authRoutes from './auth';
import userRoutes from './users';
import settingsRoutes from './settings';


const router = express.Router();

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
      health: '/api/health'
    },
    documentation: 'https://github.com/your-repo/money-manager/docs'
  });
});

// Mount route modules
router.use('/auth', authRoutes);
router.use('/users', userRoutes);
router.use('/settings', settingsRoutes);


// Mount other routes as they are created
// router.use('/categories', categoryRoutes);
// router.use('/accounts', accountRoutes);
// router.use('/transactions', transactionRoutes);
// router.use('/transfers', transferRoutes);
// router.use('/analytics', analyticsRoutes);
// router.use('/settings', settingsRoutes);

export default router;