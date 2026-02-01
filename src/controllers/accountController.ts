import { Request, Response } from 'express';
import mongoose from 'mongoose';
import { Account, IAccount } from '../models/Account';
import { Transaction } from '../models/Transaction';
import { Transfer } from '../models/Transfer';

// Get all accounts for the authenticated user
export const getAllAccounts = async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = req.user?._id;
    
    if (!userId) {
      res.status(401).json({ 
        success: false, 
        message: 'User not authenticated' 
      });
      return;
    }

    const accounts = await Account.find({ userId })
      .sort({ createdAt: -1 })
      .select('-__v');

    const accountsWithStats = await Promise.all(
      accounts.map(async (account) => {
        // Get transaction count for this account
        const transactionCount = await Transaction.countDocuments({ 
          accountId: account._id 
        });

        // Get last transaction date
        const lastTransaction = await Transaction.findOne({ 
          accountId: account._id 
        })
          .sort({ createdAt: -1 })
          .select('createdAt');

        return {
          ...account.toJSON(),
          transactionCount,
          lastTransactionDate: lastTransaction?.createdAt || null
        };
      })
    );

    res.status(200).json({
      success: true,
      data: accountsWithStats
    });
  } catch (error) {
    console.error('Get accounts error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch accounts',
      error: process.env.NODE_ENV === 'development' ? error : undefined
    });
  }
};

// Get a specific account by ID
export const getAccountById = async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = req.user?._id;
    const { accountId } = req.params;

    if (!userId) {
      res.status(401).json({ 
        success: false, 
        message: 'User not authenticated' 
      });
      return;
    }

    if (!mongoose.Types.ObjectId.isValid(accountId as string)) {
      res.status(400).json({
        success: false,
        message: 'Invalid account ID format'
      });
      return;
    }

    const account = await Account.findOne({ 
      _id: accountId, 
      userId 
    }).select('-__v');

    if (!account) {
      res.status(404).json({
        success: false,
        message: 'Account not found'
      });
      return;
    }

    // Get additional account statistics
    const [transactionCount, lastTransaction, totalIncome, totalExpense] = await Promise.all([
      Transaction.countDocuments({ accountId }),
      Transaction.findOne({ accountId }).sort({ createdAt: -1 }).select('createdAt'),
      Transaction.aggregate([
        { $match: { accountId: new mongoose.Types.ObjectId(accountId as string), type: 'income' } },
        { $group: { _id: null, total: { $sum: '$amount' } } }
      ]),
      Transaction.aggregate([
        { $match: { accountId: new mongoose.Types.ObjectId(accountId as string), type: 'expense' } },
        { $group: { _id: null, total: { $sum: '$amount' } } }
      ])
    ]);

    const accountWithStats = {
      ...account.toJSON(),
      transactionCount,
      lastTransactionDate: lastTransaction?.createdAt || null,
      totalIncome: totalIncome[0]?.total || 0,
      totalExpense: totalExpense[0]?.total || 0
    };

    res.status(200).json({
      success: true,
      data: accountWithStats
    });
  } catch (error) {
    console.error('Get account by ID error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch account',
      error: process.env.NODE_ENV === 'development' ? error : undefined
    });
  }
};

// Create a new account
export const createAccount = async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = req.user?._id;
    const { name, type, balance = 0 } = req.body;

    if (!userId) {
      res.status(401).json({ 
        success: false, 
        message: 'User not authenticated' 
      });
      return;
    }

    // Check if account with same name already exists for this user
    const existingAccount = await Account.findOne({ 
      userId, 
      name: { $regex: new RegExp(`^${name}$`, 'i') } 
    });

    if (existingAccount) {
      res.status(409).json({
        success: false,
        message: 'An account with this name already exists'
      });
      return;
    }

    // Create the new account
    const newAccount = new Account({
      userId,
      name: name.trim(),
      type,
      balance: Number(balance)
    });

    await newAccount.save();

    res.status(201).json({
      success: true,
      message: 'Account created successfully',
      data: newAccount
    });
  } catch (error) {
    console.error('Create account error:', error);
    if (error instanceof mongoose.Error.ValidationError) {
      const validationErrors = Object.values(error.errors).map(err => err.message);
      res.status(400).json({
        success: false,
        message: 'Validation error',
        errors: validationErrors
      });
      return;
    }

    res.status(500).json({
      success: false,
      message: 'Failed to create account',
      error: process.env.NODE_ENV === 'development' ? error : undefined
    });
  }
};

// Update an existing account
export const updateAccount = async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = req.user?._id;
    const { accountId } = req.params;
    const { name, type } = req.body; // Note: balance updates should happen through transactions, not direct updates

    if (!userId) {
      res.status(401).json({ 
        success: false, 
        message: 'User not authenticated' 
      });
      return;
    }

    if (!mongoose.Types.ObjectId.isValid(accountId as string)) {
      res.status(400).json({
        success: false,
        message: 'Invalid account ID format'
      });
      return;
    }

    // Check if account exists and belongs to user
    const account = await Account.findOne({ 
      _id: accountId, 
      userId 
    });

    if (!account) {
      res.status(404).json({
        success: false,
        message: 'Account not found'
      });
      return;
    }

    // Check if new name conflicts with existing accounts (excluding current account)
    if (name && name !== account.name) {
      const existingAccount = await Account.findOne({
        userId,
        _id: { $ne: new mongoose.Types.ObjectId(accountId as string) },
        name: { $regex: new RegExp(`^${name}$`, 'i') }
      });

      if (existingAccount) {
        res.status(409).json({
          success: false,
          message: 'An account with this name already exists'
        });
        return;
      }
    }

    // Update account
    const updatedAccount = await Account.findByIdAndUpdate(
      accountId,
      {
        ...(name && { name: name.trim() }),
        ...(type && { type })
      },
      { new: true, runValidators: true }
    ).select('-__v');

    res.status(200).json({
      success: true,
      message: 'Account updated successfully',
      data: updatedAccount
    });
  } catch (error) {
    console.error('Update account error:', error);
    if (error instanceof mongoose.Error.ValidationError) {
      const validationErrors = Object.values(error.errors).map(err => err.message);
      res.status(400).json({
        success: false,
        message: 'Validation error',
        errors: validationErrors
      });
      return;
    }

    res.status(500).json({
      success: false,
      message: 'Failed to update account',
      error: process.env.NODE_ENV === 'development' ? error : undefined
    });
  }
};

// Delete an account (with safety checks)
export const deleteAccount = async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = req.user?._id;
    const { accountId } = req.params;

    if (!userId) {
      res.status(401).json({ 
        success: false, 
        message: 'User not authenticated' 
      });
      return;
    }

    if (!mongoose.Types.ObjectId.isValid(accountId as string)) {
      res.status(400).json({
        success: false,
        message: 'Invalid account ID format'
      });
      return;
    }

    // Check if account exists and belongs to user
    const account = await Account.findOne({ 
      _id: accountId, 
      userId 
    });

    if (!account) {
      res.status(404).json({
        success: false,
        message: 'Account not found'
      });
      return;
    }

    // Check for existing transactions
    const transactionCount = await Transaction.countDocuments({ accountId });
    if (transactionCount > 0) {
      res.status(400).json({
        success: false,
        message: `Cannot delete account with ${transactionCount} transaction(s). Please delete all transactions first.`
      });
      return;
    }

    // Check for existing transfers
    const transferCount = await Transfer.countDocuments({
      $or: [
        { fromAccountId: accountId },
        { toAccountId: accountId }
      ]
    });
    
    if (transferCount > 0) {
      res.status(400).json({
        success: false,
        message: `Cannot delete account with ${transferCount} transfer(s). Please delete all transfers first.`
      });
      return;
    }

    // Delete the account
    await Account.findByIdAndDelete(accountId);

    res.status(200).json({
      success: true,
      message: 'Account deleted successfully'
    });
  } catch (error) {
    console.error('Delete account error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to delete account',
      error: process.env.NODE_ENV === 'development' ? error : undefined
    });
  }
};

// Get all transactions for a specific account
export const getAccountTransactions = async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = req.user?._id;
    const { accountId } = req.params;
    const { 
      page = '1', 
      limit = '20', 
      type,
      startDate,
      endDate,
      categoryId,
      division
    } = req.query;

    if (!userId) {
      res.status(401).json({ 
        success: false, 
        message: 'User not authenticated' 
      });
      return;
    }

    if (!mongoose.Types.ObjectId.isValid(accountId as string)) {
      res.status(400).json({
        success: false,
        message: 'Invalid account ID format'
      });
      return;
    }

    // Verify account belongs to user
    const account = await Account.findOne({ 
      _id: accountId, 
      userId 
    });

    if (!account) {
      res.status(404).json({
        success: false,
        message: 'Account not found'
      });
      return;
    }

    // Build query filters
    const query: any = { accountId, userId };

    if (type && ['income', 'expense'].includes(type as string)) {
      query.type = type;
    }

    if (categoryId && mongoose.Types.ObjectId.isValid(categoryId as string)) {
      query.categoryId = categoryId;
    }

    if (division && ['office', 'personal'].includes(division as string)) {
      query.division = division;
    }

    if (startDate || endDate) {
      query.date = {};
      if (startDate) query.date.$gte = new Date(startDate as string);
      if (endDate) query.date.$lte = new Date(endDate as string);
    }

    // Pagination
    const pageNumber = Math.max(1, parseInt(page as string));
    const limitNumber = Math.min(100, Math.max(1, parseInt(limit as string)));
    const skip = (pageNumber - 1) * limitNumber;

    // Execute queries
    const [transactions, totalCount] = await Promise.all([
      Transaction.find(query)
        .populate('categoryId', 'name type')
        .populate('accountId', 'name type')
        .sort({ date: -1, createdAt: -1 })
        .skip(skip)
        .limit(limitNumber)
        .select('-__v'),
      Transaction.countDocuments(query)
    ]);

    const totalPages = Math.ceil(totalCount / limitNumber);

    res.status(200).json({
      success: true,
      data: {
        account: account,
        transactions,
        pagination: {
          currentPage: pageNumber,
          totalPages,
          totalCount,
          limit: limitNumber,
          hasNextPage: pageNumber < totalPages,
          hasPrevPage: pageNumber > 1
        }
      }
    });
  } catch (error) {
    console.error('Get account transactions error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch account transactions',
      error: process.env.NODE_ENV === 'development' ? error : undefined
    });
  }
};

// Get account summary with balance history
export const getAccountSummary = async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = req.user?._id;
    const { period = '30' } = req.query; // days

    if (!userId) {
      res.status(401).json({ 
        success: false, 
        message: 'User not authenticated' 
      });
      return;
    }

    const daysBack = Math.max(1, Math.min(365, parseInt(period as string)));
    const startDate = new Date();
    startDate.setDate(startDate.getDate() - daysBack);

    // Get all accounts with recent activity
    const accounts = await Account.find({ userId }).select('-__v');

    const accountSummaries = await Promise.all(
      accounts.map(async (account) => {
        // Get recent transactions for balance calculation
        const recentTransactions = await Transaction.find({
          accountId: account._id,
          date: { $gte: startDate }
        }).sort({ date: 1 });

        // Calculate balance history (simplified version)
        let runningBalance = account.balance;
        const balanceHistory: Array<{ date: Date; balance: number }> = [];

        // Calculate initial balance (balance minus recent activity)
        const totalRecentIncome = recentTransactions
          .filter(t => t.type === 'income')
          .reduce((sum, t) => sum + t.amount, 0);
        
        const totalRecentExpense = recentTransactions
          .filter(t => t.type === 'expense')
          .reduce((sum, t) => sum + t.amount, 0);

        const initialBalance = account.balance - totalRecentIncome + totalRecentExpense;
        balanceHistory.push({ date: startDate, balance: initialBalance });

        // Build balance history
        recentTransactions.forEach(transaction => {
          if (transaction.type === 'income') {
            runningBalance += transaction.amount;
          } else {
            runningBalance -= transaction.amount;
          }
          balanceHistory.push({ 
            date: transaction.date, 
            balance: runningBalance 
          });
        });

        return {
          account: account.toJSON(),
          balanceHistory,
          totalTransactions: await Transaction.countDocuments({ accountId: account._id }),
          recentTransactionCount: recentTransactions.length
        };
      })
    );

    res.status(200).json({
      success: true,
      data: {
        period: `${daysBack} days`,
        accounts: accountSummaries,
        totalAccounts: accounts.length,
        totalBalance: accounts.reduce((sum, acc) => sum + acc.balance, 0)
      }
    });
  } catch (error) {
    console.error('Get account summary error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch account summary',
      error: process.env.NODE_ENV === 'development' ? error : undefined
    });
  }
};