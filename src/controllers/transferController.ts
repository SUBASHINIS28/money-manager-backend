import { Request, Response } from 'express';
import mongoose from 'mongoose';
import { Transfer, ITransfer } from '../models/Transfer';
import { Account, IAccount } from '../models/Account';

// Get all transfers for the authenticated user
export const getAllTransfers = async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = req.user?._id;
    const { 
      page = '1', 
      limit = '20', 
      startDate, 
      endDate,
      accountId 
    } = req.query;

    if (!userId) {
      res.status(401).json({ 
        success: false, 
        message: 'User not authenticated' 
      });
      return;
    }

    // Build query filters
    const query: any = { userId };

    if (accountId && mongoose.Types.ObjectId.isValid(accountId as string)) {
      query.$or = [
        { fromAccountId: accountId },
        { toAccountId: accountId }
      ];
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
    const [transfers, totalCount] = await Promise.all([
      Transfer.find(query)
        .populate('fromAccountId', 'name type')
        .populate('toAccountId', 'name type')
        .sort({ date: -1, createdAt: -1 })
        .skip(skip)
        .limit(limitNumber)
        .select('-__v'),
      Transfer.countDocuments(query)
    ]);

    const totalPages = Math.ceil(totalCount / limitNumber);

    res.status(200).json({
      success: true,
      data: {
        transfers,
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
    console.error('Get transfers error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch transfers',
      error: process.env.NODE_ENV === 'development' ? error : undefined
    });
  }
};

// Get a specific transfer by ID
export const getTransferById = async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = req.user?._id;
    const { transferId } = req.params;

    if (!userId) {
      res.status(401).json({ 
        success: false, 
        message: 'User not authenticated' 
      });
      return;
    }

    if (!mongoose.Types.ObjectId.isValid(transferId as string)) {
      res.status(400).json({
        success: false,
        message: 'Invalid transfer ID format'
      });
      return;
    }

    const transfer = await Transfer.findOne({ 
      _id: transferId, 
      userId 
    })
      .populate('fromAccountId', 'name type balance')
      .populate('toAccountId', 'name type balance')
      .select('-__v');

    if (!transfer) {
      res.status(404).json({
        success: false,
        message: 'Transfer not found'
      });
      return;
    }

    // Check if transfer can be reversed (within 24 hours)
    const canReverse = new Date() < new Date(transfer.createdAt.getTime() + 24 * 60 * 60 * 1000);

    res.status(200).json({
      success: true,
      data: {
        ...transfer.toJSON(),
        canReverse,
        reversalDeadline: new Date(transfer.createdAt.getTime() + 24 * 60 * 60 * 1000)
      }
    });
  } catch (error) {
    console.error('Get transfer by ID error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch transfer',
      error: process.env.NODE_ENV === 'development' ? error : undefined
    });
  }
};

// Create a new money transfer (atomic operation)
export const createTransfer = async (req: Request, res: Response): Promise<void> => {
  const session = await mongoose.startSession();
  
  try {
    await session.startTransaction();
    
    const userId = req.user?._id;
    const { 
      fromAccountId, 
      toAccountId, 
      amount, 
      description = 'Money Transfer',
      date = new Date() 
    } = req.body;

    if (!userId) {
      res.status(401).json({ 
        success: false, 
        message: 'User not authenticated' 
      });
      return;
    }

    // Validate input
    if (!fromAccountId || !toAccountId || !amount) {
      res.status(400).json({
        success: false,
        message: 'From account, to account, and amount are required'
      });
      return;
    }

    if (fromAccountId === toAccountId) {
      res.status(400).json({
        success: false,
        message: 'Cannot transfer to the same account'
      });
      return;
    }

    if (amount <= 0) {
      res.status(400).json({
        success: false,
        message: 'Transfer amount must be greater than 0'
      });
      return;
    }

    // Validate account IDs
    if (!mongoose.Types.ObjectId.isValid(fromAccountId) || 
        !mongoose.Types.ObjectId.isValid(toAccountId)) {
      res.status(400).json({
        success: false,
        message: 'Invalid account ID format'
      });
      return;
    }

    // Get both accounts and verify ownership
    const [fromAccount, toAccount] = await Promise.all([
      Account.findOne({ _id: fromAccountId, userId }).session(session),
      Account.findOne({ _id: toAccountId, userId }).session(session)
    ]);

    if (!fromAccount) {
      res.status(404).json({
        success: false,
        message: 'Source account not found'
      });
      return;
    }

    if (!toAccount) {
      res.status(404).json({
        success: false,
        message: 'Destination account not found'
      });
      return;
    }

    // Check sufficient balance in source account
    if (fromAccount.balance < amount) {
      res.status(400).json({
        success: false,
        message: `Insufficient balance. Available: ${fromAccount.balance}, Required: ${amount}`
      });
      return;
    }

    // Update account balances
    const [updatedFromAccount, updatedToAccount] = await Promise.all([
      Account.findByIdAndUpdate(
        fromAccountId,
        { $inc: { balance: -amount } },
        { session, new: true }
      ),
      Account.findByIdAndUpdate(
        toAccountId,
        { $inc: { balance: amount } },
        { session, new: true }
      )
    ]);

    // Create transfer record
    const newTransfer = new Transfer({
      userId,
      fromAccountId,
      toAccountId,
      amount: Number(amount),
      description: description.trim(),
      date: new Date(date)
    });

    const savedTransfer = await newTransfer.save({ session });

    // Populate the saved transfer for response
    const populatedTransfer = await Transfer.findById(savedTransfer._id)
      .populate('fromAccountId', 'name type balance')
      .populate('toAccountId', 'name type balance')
      .session(session);

    await session.commitTransaction();

    res.status(201).json({
      success: true,
      message: 'Transfer completed successfully',
      data: {
        transfer: populatedTransfer,
        fromAccountNewBalance: updatedFromAccount?.balance,
        toAccountNewBalance: updatedToAccount?.balance
      }
    });
  } catch (error) {
    await session.abortTransaction();
    console.error('Create transfer error:', error);
    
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
      message: 'Failed to complete transfer',
      error: process.env.NODE_ENV === 'development' ? error : undefined
    });
  } finally {
    await session.endSession();
  }
};

// Reverse a transfer (within 24 hours)
export const reverseTransfer = async (req: Request, res: Response): Promise<void> => {
  const session = await mongoose.startSession();
  
  try {
    await session.startTransaction();
    
    const userId = req.user?._id;
    const { transferId } = req.params;
    const { reason = 'Transfer reversal' } = req.body;

    if (!userId) {
      res.status(401).json({ 
        success: false, 
        message: 'User not authenticated' 
      });
      return;
    }

    if (!mongoose.Types.ObjectId.isValid(transferId as string)) {
      res.status(400).json({
        success: false,
        message: 'Invalid transfer ID format'
      });
      return;
    }

    // Find the original transfer
    const originalTransfer = await Transfer.findOne({ 
      _id: transferId, 
      userId 
    }).session(session);

    if (!originalTransfer) {
      res.status(404).json({
        success: false,
        message: 'Transfer not found'
      });
      return;
    }

    // Check if transfer can be reversed (within 24 hours)
    const transferAge = new Date().getTime() - originalTransfer.createdAt.getTime();
    const maxReversalTime = 24 * 60 * 60 * 1000; // 24 hours in milliseconds

    if (transferAge > maxReversalTime) {
      res.status(400).json({
        success: false,
        message: 'Transfer can only be reversed within 24 hours of creation'
      });
      return;
    }

    // Check if transfer has already been reversed
    const existingReversal = await Transfer.findOne({
      userId,
      fromAccountId: originalTransfer.toAccountId,
      toAccountId: originalTransfer.fromAccountId,
      amount: originalTransfer.amount,
      description: { $regex: /reversal|reverse/i },
      createdAt: { $gte: originalTransfer.createdAt }
    }).session(session);

    if (existingReversal) {
      res.status(400).json({
        success: false,
        message: 'This transfer has already been reversed'
      });
      return;
    }

    // Get both accounts for balance verification
    const [fromAccount, toAccount] = await Promise.all([
      Account.findById(originalTransfer.toAccountId).session(session),
      Account.findById(originalTransfer.fromAccountId).session(session)
    ]);

    if (!fromAccount || !toAccount) {
      res.status(404).json({
        success: false,
        message: 'One or both accounts not found'
      });
      return;
    }

    // Check if the account has sufficient balance for reversal
    if (fromAccount.balance < originalTransfer.amount) {
      res.status(400).json({
        success: false,
        message: `Insufficient balance in destination account for reversal. Available: ${fromAccount.balance}, Required: ${originalTransfer.amount}`
      });
      return;
    }

    // Create the reverse transfer (swap accounts and amounts)
    const reverseTransfer = new Transfer({
      userId,
      fromAccountId: originalTransfer.toAccountId,
      toAccountId: originalTransfer.fromAccountId,
      amount: originalTransfer.amount,
      description: `${reason} (Reversal of transfer from ${new Date(originalTransfer.createdAt).toLocaleDateString()})`,
      date: new Date()
    });

    // Update account balances (reverse the original transaction)
    const [updatedFromAccount, updatedToAccount] = await Promise.all([
      Account.findByIdAndUpdate(
        originalTransfer.toAccountId,
        { $inc: { balance: -originalTransfer.amount } },
        { session, new: true }
      ),
      Account.findByIdAndUpdate(
        originalTransfer.fromAccountId,
        { $inc: { balance: originalTransfer.amount } },
        { session, new: true }
      )
    ]);

    const savedReverseTransfer = await reverseTransfer.save({ session });

    // Populate the reverse transfer for response
    const populatedReverseTransfer = await Transfer.findById(savedReverseTransfer._id)
      .populate('fromAccountId', 'name type balance')
      .populate('toAccountId', 'name type balance')
      .session(session);

    await session.commitTransaction();

    res.status(201).json({
      success: true,
      message: 'Transfer reversed successfully',
      data: {
        originalTransfer,
        reverseTransfer: populatedReverseTransfer,
        fromAccountNewBalance: updatedFromAccount?.balance,
        toAccountNewBalance: updatedToAccount?.balance
      }
    });
  } catch (error) {
    await session.abortTransaction();
    console.error('Reverse transfer error:', error);
    
    res.status(500).json({
      success: false,
      message: 'Failed to reverse transfer',
      error: process.env.NODE_ENV === 'development' ? error : undefined
    });
  } finally {
    await session.endSession();
  }
};

// Delete a transfer (only if within 1 hour and no dependent transactions)
export const deleteTransfer = async (req: Request, res: Response): Promise<void> => {
  const session = await mongoose.startSession();
  
  try {
    await session.startTransaction();
    
    const userId = req.user?._id;
    const { transferId } = req.params;

    if (!userId) {
      res.status(401).json({ 
        success: false, 
        message: 'User not authenticated' 
      });
      return;
    }

    if (!mongoose.Types.ObjectId.isValid(transferId as string)) {
      res.status(400).json({
        success: false,
        message: 'Invalid transfer ID format'
      });
      return;
    }

    // Find the transfer
    const transfer = await Transfer.findOne({ 
      _id: transferId, 
      userId 
    }).session(session);

    if (!transfer) {
      res.status(404).json({
        success: false,
        message: 'Transfer not found'
      });
      return;
    }

    // Check if transfer can be deleted (within 1 hour)
    const transferAge = new Date().getTime() - transfer.createdAt.getTime();
    const maxDeletionTime = 60 * 60 * 1000; // 1 hour in milliseconds

    if (transferAge > maxDeletionTime) {
      res.status(400).json({
        success: false,
        message: 'Transfer can only be deleted within 1 hour of creation'
      });
      return;
    }

    // Get both accounts
    const [fromAccount, toAccount] = await Promise.all([
      Account.findById(transfer.fromAccountId).session(session),
      Account.findById(transfer.toAccountId).session(session)
    ]);

    if (!fromAccount || !toAccount) {
      res.status(404).json({
        success: false,
        message: 'One or both accounts not found'
      });
      return;
    }

    // Check if the destination account has sufficient balance to reverse
    if (toAccount.balance < transfer.amount) {
      res.status(400).json({
        success: false,
        message: `Cannot delete transfer: Insufficient balance in destination account for reversal. Available: ${toAccount.balance}, Required: ${transfer.amount}`
      });
      return;
    }

    // Reverse the account balance changes
    await Promise.all([
      Account.findByIdAndUpdate(
        transfer.fromAccountId,
        { $inc: { balance: transfer.amount } },
        { session }
      ),
      Account.findByIdAndUpdate(
        transfer.toAccountId,
        { $inc: { balance: -transfer.amount } },
        { session }
      )
    ]);

    // Delete the transfer
    await Transfer.findByIdAndDelete(transferId).session(session);

    await session.commitTransaction();

    res.status(200).json({
      success: true,
      message: 'Transfer deleted successfully and account balances restored'
    });
  } catch (error) {
    await session.abortTransaction();
    console.error('Delete transfer error:', error);
    
    res.status(500).json({
      success: false,
      message: 'Failed to delete transfer',
      error: process.env.NODE_ENV === 'development' ? error : undefined
    });
  } finally {
    await session.endSession();
  }
};

// Get transfer statistics
export const getTransferStatistics = async (req: Request, res: Response): Promise<void> => {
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

    // Get transfer statistics
    const [
      totalTransfers,
      recentTransfers,
      totalAmount,
      recentAmount,
      accountTransferCounts,
      dailyTransferVolume
    ] = await Promise.all([
      Transfer.countDocuments({ userId }),
      Transfer.countDocuments({ 
        userId, 
        createdAt: { $gte: startDate } 
      }),
      Transfer.aggregate([
        { $match: { userId: new mongoose.Types.ObjectId(userId) } },
        { $group: { _id: null, total: { $sum: '$amount' } } }
      ]),
      Transfer.aggregate([
        { 
          $match: { 
            userId: new mongoose.Types.ObjectId(userId),
            createdAt: { $gte: startDate }
          } 
        },
        { $group: { _id: null, total: { $sum: '$amount' } } }
      ]),
      Transfer.aggregate([
        { $match: { userId: new mongoose.Types.ObjectId(userId) } },
        {
          $group: {
            _id: '$fromAccountId',
            outgoingCount: { $sum: 1 },
            outgoingAmount: { $sum: '$amount' }
          }
        },
        {
          $lookup: {
            from: 'accounts',
            localField: '_id',
            foreignField: '_id',
            as: 'account'
          }
        }
      ]),
      Transfer.aggregate([
        { 
          $match: { 
            userId: new mongoose.Types.ObjectId(userId),
            createdAt: { $gte: startDate }
          } 
        },
        {
          $group: {
            _id: {
              year: { $year: '$createdAt' },
              month: { $month: '$createdAt' },
              day: { $dayOfMonth: '$createdAt' }
            },
            count: { $sum: 1 },
            amount: { $sum: '$amount' }
          }
        },
        { $sort: { '_id.year': 1, '_id.month': 1, '_id.day': 1 } }
      ])
    ]);

    res.status(200).json({
      success: true,
      data: {
        period: `${daysBack} days`,
        totalTransfers,
        recentTransfers,
        totalAmount: totalAmount[0]?.total || 0,
        recentAmount: recentAmount[0]?.total || 0,
        accountTransferCounts,
        dailyTransferVolume,
        averageTransferAmount: totalTransfers > 0 ? (totalAmount[0]?.total || 0) / totalTransfers : 0,
        recentAverageTransferAmount: recentTransfers > 0 ? (recentAmount[0]?.total || 0) / recentTransfers : 0
      }
    });
  } catch (error) {
    console.error('Get transfer statistics error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch transfer statistics',
      error: process.env.NODE_ENV === 'development' ? error : undefined
    });
  }
};