import { Request, Response } from 'express';
import { User, Settings, Account, IUser } from '../models';

interface AuthRequest extends Request {
  user?: IUser;
  userId?: string;
}

class UserController {
  // Get user dashboard data
  static async getDashboardData(req: AuthRequest, res: Response): Promise<void> {
    try {
      const userId = req.userId;

      if (!userId) {
        res.status(401).json({
          success: false,
          error: {
            code: 'UNAUTHORIZED',
            message: 'User not authenticated'
          }
        });
        return;
      }

      // Get user accounts
      const accounts = await Account.find({ userId });
      
      // Calculate total balance
      const totalBalance = accounts.reduce((sum, account) => sum + account.balance, 0);

      // Get user settings (create default if doesn't exist)
      let userSettings = await Settings.findOne({ userId });
      if (!userSettings) {
        userSettings = new Settings({
          userId,
          theme: 'light',
          currency: 'INR',
          language: 'en',
          notifications: true,
          dateFormat: 'DD/MM/YYYY',
          timeFormat: '12h'
        });
        await userSettings.save();
      }

      res.status(200).json({
        success: true,
        data: {
          accounts,
          totalBalance,
          accountCount: accounts.length,
          settings: userSettings
        }
      });

    } catch (error: any) {
      console.error('❌ Get dashboard data error:', error);
      res.status(500).json({
        success: false,
        error: {
          code: 'DASHBOARD_ERROR',
          message: 'Failed to fetch dashboard data'
        }
      });
    }
  }

  // Delete user account (optional feature)
  static async deleteAccount(req: AuthRequest, res: Response): Promise<void> {
    try {
      const user = req.user;
      const { password } = req.body;

      if (!user) {
        res.status(401).json({
          success: false,
          error: {
            code: 'UNAUTHORIZED',
            message: 'User not authenticated'
          }
        });
        return;
      }

      // Verify password before deletion
      const userWithPassword = await User.findById(user._id).select('+password');

      if (!userWithPassword) {
        res.status(404).json({
          success: false,
          error: {
            code: 'USER_NOT_FOUND',
            message: 'User not found'
          }
        });
        return;
      }

      const isPasswordValid = await userWithPassword.comparePassword(password);

      if (!isPasswordValid) {
        res.status(401).json({
          success: false,
          error: {
            code: 'INVALID_PASSWORD',
            message: 'Password is incorrect'
          }
        });
        return;
      }

      // Delete user and all related data
      await Promise.all([
        User.findByIdAndDelete(user._id),
        Settings.deleteMany({ userId: user._id }),
        Account.deleteMany({ userId: user._id })
        // Add other models when they're created (Transactions, Transfers)
      ]);

      res.status(200).json({
        success: true,
        message: 'Account deleted successfully'
      });

      console.log('✅ User account deleted:', user.email);

    } catch (error: any) {
      console.error('❌ Delete account error:', error);
      res.status(500).json({
        success: false,
        error: {
          code: 'DELETE_ERROR',
          message: 'Failed to delete account'
        }
      });
    }
  }

  // Get user statistics
  static async getUserStats(req: AuthRequest, res: Response): Promise<void> {
    try {
      const userId = req.userId;

      if (!userId) {
        res.status(401).json({
          success: false,
          error: {
            code: 'UNAUTHORIZED',
            message: 'User not authenticated'
          }
        });
        return;
      }

      // Get user registration date
      const user = await User.findById(userId);
      
      if (!user) {
        res.status(404).json({
          success: false,
          error: {
            code: 'USER_NOT_FOUND',
            message: 'User not found'
          }
        });
        return;
      }

      // Calculate account-related stats
      const accounts = await Account.find({ userId });
      const totalBalance = accounts.reduce((sum, account) => sum + account.balance, 0);

      // Calculate days since registration
      const daysSinceRegistration = Math.floor(
        (Date.now() - (user.createdAt?.getTime() || Date.now())) / (1000 * 60 * 60 * 24)
      );

      res.status(200).json({
        success: true,
        data: {
          memberSince: user.createdAt,
          daysSinceRegistration,
          totalAccounts: accounts.length,
          totalBalance,
          // These will be added in later phases
          totalTransactions: 0,
          totalIncome: 0,
          totalExpenses: 0
        }
      });

    } catch (error: any) {
      console.error('❌ Get user stats error:', error);
      res.status(500).json({
        success: false,
        error: {
          code: 'STATS_ERROR',
          message: 'Failed to fetch user statistics'
        }
      });
    }
  }
}

export default UserController;