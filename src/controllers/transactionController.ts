import { Request, Response } from 'express';
import { validationResult } from 'express-validator';
import { Types } from 'mongoose';
import { Transaction } from '../models/Transaction';
import { Category } from '../models/Category';
import { Account } from '../models/Account';

// Get all transactions with filters and pagination
export const getTransactions = async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = req.userId;
    const {
      page = 1,
      limit = 10,
      type,
      division,
      categoryId,
      accountId,
      dateFrom,
      dateTo,
      search,
      sortBy = 'date',
      sortOrder = 'desc'
    } = req.query;

    // Build query
    const query: any = { userId: new Types.ObjectId(userId) };

    if (type && type !== 'all') {
      query.type = type;
    }

    if (division && division !== 'all') {
      query.division = division;
    }

    if (categoryId && categoryId !== 'all') {
      query.categoryId = new Types.ObjectId(categoryId as string);
    }

    if (accountId && accountId !== 'all') {
      query.accountId = new Types.ObjectId(accountId as string);
    }

    // Date range filter
    if (dateFrom || dateTo) {
      query.date = {};
      if (dateFrom) {
        query.date.$gte = new Date(dateFrom as string);
      }
      if (dateTo) {
        query.date.$lte = new Date(dateTo as string);
      }
    }

    // Text search
    if (search && search.toString().trim()) {
      query.$text = { $search: search.toString().trim() };
    }

    // Pagination
    const pageNum = parseInt(page as string, 10);
    const limitNum = parseInt(limit as string, 10);
    const skip = (pageNum - 1) * limitNum;

    // Sort order
    const sortDirection = sortOrder === 'desc' ? -1 : 1;
    const sortObject: any = {};
    sortObject[sortBy as string] = sortDirection;

    // Execute queries
    const [transactions, totalCount] = await Promise.all([
      Transaction.find(query)
        .populate('categoryId', 'name type')
        .populate('accountId', 'name type')
        .sort(sortObject)
        .skip(skip)
        .limit(limitNum)
        .lean(),
      Transaction.countDocuments(query)
    ]);

    // Calculate pagination info
    const totalPages = Math.ceil(totalCount / limitNum);

    res.status(200).json({
      success: true,
      data: {
        transactions,
        pagination: {
          currentPage: pageNum,
          totalPages,
          totalItems: totalCount,
          itemsPerPage: limitNum,
          hasNext: pageNum < totalPages,
          hasPrev: pageNum > 1
        }
      }
    });
  } catch (error) {
    console.error('Error fetching transactions:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch transactions',
      error: process.env.NODE_ENV === 'development' ? error : {}
    });
  }
};

// Get transaction by ID
export const getTransactionById = async (req: Request, res: Response): Promise<void> => {
  try {
    const { transactionId } = req.params;
    const userId = req.userId;

    if (!Types.ObjectId.isValid(transactionId as string)) {
      res.status(400).json({
        success: false,
        message: 'Invalid transaction ID'
      });
      return;
    }

    const transaction = await Transaction.findOne({
      _id: transactionId,
      userId: new Types.ObjectId(userId)
    })
      .populate('categoryId', 'name type')
      .populate('accountId', 'name type')
      .lean();

    if (!transaction) {
      res.status(404).json({
        success: false,
        message: 'Transaction not found'
      });
      return;
    }

    res.status(200).json({
      success: true,
      data: transaction
    });
  } catch (error) {
    console.error('Error fetching transaction:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch transaction',
      error: process.env.NODE_ENV === 'development' ? error : {}
    });
  }
};

// Create new transaction
export const createTransaction = async (req: Request, res: Response): Promise<void> => {
  try {
    // Check validation errors
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      res.status(400).json({
        success: false,
        message: 'Validation failed',
        errors: errors.array()
      });
      return;
    }

    const userId = req.userId;
    const { type, amount, description, categoryId, division, accountId, date } = req.body;

    // Verify category exists and type is compatible
    const category = await Category.findById(categoryId);
    if (!category) {
      res.status(400).json({
        success: false,
        message: 'Invalid category'
      });
      return;
    }

    if (category.type !== 'both' && category.type !== type) {
      res.status(400).json({
        success: false,
        message: `Category "${category.name}" cannot be used for ${type} transactions`
      });
      return;
    }

    // Verify account exists and belongs to user
    const account = await Account.findOne({
      _id: accountId,
      userId: new Types.ObjectId(userId)
    });

    if (!account) {
      res.status(400).json({
        success: false,
        message: 'Invalid account or account does not belong to user'
      });
      return;
    }

    // For expense transactions, check if account has sufficient balance
    if (type === 'expense' && account.balance < amount) {
      res.status(400).json({
        success: false,
        message: 'Insufficient account balance'
      });
      return;
    }

    // Create transaction
    const transaction = new Transaction({
      userId: new Types.ObjectId(userId),
      type,
      amount,
      description,
      categoryId: new Types.ObjectId(categoryId),
      division,
      accountId: new Types.ObjectId(accountId),
      date: new Date(date)
    });

    await transaction.save();

    // Update account balance
    const balanceChange = type === 'income' ? amount : -amount;
    await Account.findByIdAndUpdate(
      accountId,
      { $inc: { balance: balanceChange } },
      { new: true }
    );

    // Populate transaction for response
    await transaction.populate('categoryId', 'name type');
    await transaction.populate('accountId', 'name type');

    res.status(201).json({
      success: true,
      message: 'Transaction created successfully',
      data: transaction
    });
  } catch (error) {
    console.error('Error creating transaction:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to create transaction',
      error: process.env.NODE_ENV === 'development' ? error : {}
    });
  }
};

// Update transaction
export const updateTransaction = async (req: Request, res: Response): Promise<void> => {
  try {
    // Check validation errors
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      res.status(400).json({
        success: false,
        message: 'Validation failed',
        errors: errors.array()
      });
      return;
    }

    const { transactionId } = req.params;
    const userId = req.userId;

    if (!Types.ObjectId.isValid(transactionId as string)) {
      res.status(400).json({
        success: false,
        message: 'Invalid transaction ID'
      });
      return;
    }

    // Find the existing transaction
    const existingTransaction = await Transaction.findOne({
      _id: transactionId,
      userId: new Types.ObjectId(userId)
    });

    if (!existingTransaction) {
      res.status(404).json({
        success: false,
        message: 'Transaction not found'
      });
      return;
    }

    // Check if transaction is still editable
    if (!existingTransaction.isEditable) {
      res.status(403).json({
        success: false,
        message: 'Transaction is no longer editable (12-hour limit exceeded)'
      });
      return;
    }

    const { type, amount, description, categoryId, division, accountId, date } = req.body;

    // If category is being changed, verify it exists and type is compatible
    if (categoryId) {
      const category = await Category.findById(categoryId);
      if (!category) {
        res.status(400).json({
          success: false,
          message: 'Invalid category'
        });
        return;
      }

      const transactionType = type || existingTransaction.type;
      if (category.type !== 'both' && category.type !== transactionType) {
        res.status(400).json({
          success: false,
          message: `Category "${category.name}" cannot be used for ${transactionType} transactions`
        });
        return;
      }
    }

    // If account is being changed, verify it exists and belongs to user
    if (accountId) {
      const account = await Account.findOne({
        _id: accountId,
        userId: new Types.ObjectId(userId)
      });

      if (!account) {
        res.status(400).json({
          success: false,
          message: 'Invalid account or account does not belong to user'
        });
        return;
      }
    }

    // Calculate balance changes
    const oldAccount = await Account.findById(existingTransaction.accountId);
    const newAccountId = accountId || existingTransaction.accountId;
    const newAmount = amount || existingTransaction.amount;
    const newType = type || existingTransaction.type;

    // Revert old transaction effect
    const oldBalanceChange = existingTransaction.type === 'income' 
      ? -existingTransaction.amount 
      : existingTransaction.amount;

    await Account.findByIdAndUpdate(
      existingTransaction.accountId,
      { $inc: { balance: oldBalanceChange } }
    );

    // Apply new transaction effect
    const newBalanceChange = newType === 'income' ? newAmount : -newAmount;
    const targetAccount = await Account.findById(newAccountId);

    // For expense transactions, check if target account has sufficient balance
    if (newType === 'expense' && (targetAccount!.balance + oldBalanceChange + newBalanceChange) < 0) {
      // Restore the old balance change since validation failed
      await Account.findByIdAndUpdate(
        existingTransaction.accountId,
        { $inc: { balance: -oldBalanceChange } }
      );

      res.status(400).json({
        success: false,
        message: 'Insufficient account balance for updated transaction'
      });
      return;
    }

    await Account.findByIdAndUpdate(
      newAccountId,
      { $inc: { balance: newBalanceChange } }
    );

    // Update transaction
    const updatedTransaction = await Transaction.findByIdAndUpdate(
      transactionId,
      {
        ...(type && { type }),
        ...(amount && { amount }),
        ...(description && { description }),
        ...(categoryId && { categoryId: new Types.ObjectId(categoryId) }),
        ...(division && { division }),
        ...(accountId && { accountId: new Types.ObjectId(accountId) }),
        ...(date && { date: new Date(date) })
      },
      { new: true, runValidators: true }
    )
      .populate('categoryId', 'name type')
      .populate('accountId', 'name type');

    res.status(200).json({
      success: true,
      message: 'Transaction updated successfully',
      data: updatedTransaction
    });
  } catch (error) {
    console.error('Error updating transaction:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to update transaction',
      error: process.env.NODE_ENV === 'development' ? error : {}
    });
  }
};

// Delete transaction
export const deleteTransaction = async (req: Request, res: Response): Promise<void> => {
  try {
    const { transactionId } = req.params;
    const userId = req.userId;

    if (!Types.ObjectId.isValid(transactionId as string)) {
      res.status(400).json({
        success: false,
        message: 'Invalid transaction ID'
      });
      return;
    }

    // Find the transaction
    const transaction = await Transaction.findOne({
      _id: transactionId,
      userId: new Types.ObjectId(userId)
    });

    if (!transaction) {
      res.status(404).json({
        success: false,
        message: 'Transaction not found'
      });
      return;
    }

    // Check if transaction is still editable
    if (!transaction.isEditable) {
      res.status(403).json({
        success: false,
        message: 'Transaction is no longer editable (12-hour limit exceeded)'
      });
      return;
    }

    // Revert the transaction effect on account balance
    const balanceChange = transaction.type === 'income' ? -transaction.amount : transaction.amount;
    await Account.findByIdAndUpdate(
      transaction.accountId,
      { $inc: { balance: balanceChange } }
    );

    // Delete the transaction
    await Transaction.findByIdAndDelete(transactionId);

    res.status(200).json({
      success: true,
      message: 'Transaction deleted successfully'
    });
  } catch (error) {
    console.error('Error deleting transaction:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to delete transaction',
      error: process.env.NODE_ENV === 'development' ? error : {}
    });
  }
};

// Get transaction statistics
export const getTransactionStatistics = async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = req.userId;
    const { division, dateFrom, dateTo } = req.query;

    // Build base query
    const baseQuery: any = { userId: new Types.ObjectId(userId) };

    if (division && division !== 'all') {
      baseQuery.division = division;
    }

    // Date range filter
    if (dateFrom || dateTo) {
      baseQuery.date = {};
      if (dateFrom) {
        baseQuery.date.$gte = new Date(dateFrom as string);
      }
      if (dateTo) {
        baseQuery.date.$lte = new Date(dateTo as string);
      }
    }

    // Aggregate statistics
    const [totalStats, categoryStats, monthlyStats] = await Promise.all([
      // Total income and expenses
      Transaction.aggregate([
        { $match: baseQuery },
        {
          $group: {
            _id: '$type',
            total: { $sum: '$amount' },
            count: { $sum: 1 },
            avgAmount: { $avg: '$amount' }
          }
        }
      ]),

      // By category breakdown
      Transaction.aggregate([
        { $match: baseQuery },
        {
          $lookup: {
            from: 'categories',
            localField: 'categoryId',
            foreignField: '_id',
            as: 'category'
          }
        },
        { $unwind: '$category' },
        {
          $group: {
            _id: {
              categoryId: '$categoryId',
              categoryName: '$category.name',
              type: '$type'
            },
            total: { $sum: '$amount' },
            count: { $sum: 1 }
          }
        },
        { $sort: { total: -1 } }
      ]),

      // Monthly breakdown
      Transaction.aggregate([
        { $match: baseQuery },
        {
          $group: {
            _id: {
              year: { $year: '$date' },
              month: { $month: '$date' },
              type: '$type'
            },
            total: { $sum: '$amount' },
            count: { $sum: 1 }
          }
        },
        { $sort: { '_id.year': -1, '_id.month': -1 } }
      ])
    ]);

    // Format the results
    const income = totalStats.find(stat => stat._id === 'income') || { total: 0, count: 0, avgAmount: 0 };
    const expense = totalStats.find(stat => stat._id === 'expense') || { total: 0, count: 0, avgAmount: 0 };

    res.status(200).json({
      success: true,
      data: {
        summary: {
          totalIncome: income.total,
          totalExpense: expense.total,
          netAmount: income.total - expense.total,
          totalTransactions: income.count + expense.count,
          avgIncome: income.avgAmount,
          avgExpense: expense.avgAmount
        },
        categoryBreakdown: categoryStats,
        monthlyBreakdown: monthlyStats
      }
    });
  } catch (error) {
    console.error('Error fetching transaction statistics:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch transaction statistics',
      error: process.env.NODE_ENV === 'development' ? error : {}
    });
  }
};