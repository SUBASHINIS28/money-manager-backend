import { Request, Response } from 'express';
import { validationResult } from 'express-validator';
import { Category, ICategory } from '../models/Category';

// Define AuthRequest interface locally since it's not exported from auth middleware
interface AuthRequest extends Request {
  userId?: string;
}

/**
 * Get all categories for the authenticated user
 */
export const getCategories = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const userId = req.user?.userId;
    if (!userId) {
      res.status(401).json({ message: 'User not authenticated' });
      return;
    }

    const { division, type, active } = req.query;
    
    // Build query filters
    const query: any = { userId };
    
    if (division && division !== 'all') {
      query.$or = [
        { division: division },
        { division: 'Both' }
      ];
    }
    
    if (type && type !== 'all') {
      query.$or = [
        ...(query.$or || []),
        { type: type },
        { type: 'both' }
      ];
    }
    
    if (active !== undefined) {
      query.isActive = active === 'true';
    }

    const categories = await Category.find(query).sort({ name: 1 });
    
    res.json({
      success: true,
      data: categories,
      total: categories.length
    });
  } catch (error) {
    console.error('Get categories error:', error);
    res.status(500).json({ 
      success: false,
      message: 'Failed to retrieve categories' 
    });
  }
};

/**
 * Get single category by ID
 */
export const getCategoryById = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const userId = req.user?.userId;
    const { id } = req.params;

    if (!userId) {
      res.status(401).json({ message: 'User not authenticated' });
      return;
    }

    const category = await Category.findOne({ _id: id, userId });
    
    if (!category) {
      res.status(404).json({ 
        success: false,
        message: 'Category not found' 
      });
      return;
    }

    res.json({
      success: true,
      data: category
    });
  } catch (error) {
    console.error('Get category by ID error:', error);
    res.status(500).json({ 
      success: false,
      message: 'Failed to retrieve category' 
    });
  }
};

/**
 * Create a new category
 */
export const createCategory = async (req: AuthRequest, res: Response): Promise<void> => {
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

    const userId = req.user?.userId;
    if (!userId) {
      res.status(401).json({ message: 'User not authenticated' });
      return;
    }

    const { name, description, type, color, icon, division } = req.body;

    // Check if category already exists for this user
    const existingCategory = await Category.findOne({ 
      userId, 
      name: { $regex: new RegExp(`^${name.trim()}$`, 'i') } 
    });

    if (existingCategory) {
      res.status(409).json({
        success: false,
        message: 'Category with this name already exists'
      });
      return;
    }

    const category = new Category({
      name: name.trim(),
      description: description?.trim(),
      type,
      color,
      icon,
      division,
      userId,
      isActive: true
    });

    const savedCategory = await category.save();

    res.status(201).json({
      success: true,
      message: 'Category created successfully',
      data: savedCategory
    });
  } catch (error) {
    console.error('Create category error:', error);
    res.status(500).json({ 
      success: false,
      message: 'Failed to create category' 
    });
  }
};

/**
 * Update an existing category
 */
export const updateCategory = async (req: AuthRequest, res: Response): Promise<void> => {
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

    const userId = req.user?.userId;
    const { id } = req.params;
    const { name, description, type, color, icon, division, isActive } = req.body;

    if (!userId) {
      res.status(401).json({ message: 'User not authenticated' });
      return;
    }

    // Check if category exists and belongs to user
    const category = await Category.findOne({ _id: id, userId });
    if (!category) {
      res.status(404).json({
        success: false,
        message: 'Category not found'
      });
      return;
    }

    // Check if name is being changed and if new name already exists
    if (name && name.trim().toLowerCase() !== category.name.toLowerCase()) {
      const existingCategory = await Category.findOne({ 
        userId, 
        name: { $regex: new RegExp(`^${name.trim()}$`, 'i') },
        _id: { $ne: id }
      });

      if (existingCategory) {
        res.status(409).json({
          success: false,
          message: 'Category with this name already exists'
        });
        return;
      }
    }

    // Update category fields
    if (name) category.name = name.trim();
    if (description !== undefined) category.description = description?.trim();
    if (type) category.type = type;
    if (color) category.color = color;
    if (icon) category.icon = icon;
    if (division) category.division = division;
    if (isActive !== undefined) category.isActive = isActive;

    const updatedCategory = await category.save();

    res.json({
      success: true,
      message: 'Category updated successfully',
      data: updatedCategory
    });
  } catch (error) {
    console.error('Update category error:', error);
    res.status(500).json({ 
      success: false,
      message: 'Failed to update category' 
    });
  }
};

/**
 * Delete a category
 */
export const deleteCategory = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const userId = req.user?.userId;
    const { id } = req.params;

    if (!userId) {
      res.status(401).json({ message: 'User not authenticated' });
      return;
    }

    // Check if category exists and belongs to user
    const category = await Category.findOne({ _id: id, userId });
    if (!category) {
      res.status(404).json({
        success: false,
        message: 'Category not found'
      });
      return;
    }

    // Soft delete by setting isActive to false
    category.isActive = false;
    await category.save();

    res.json({
      success: true,
      message: 'Category deleted successfully'
    });
  } catch (error) {
    console.error('Delete category error:', error);
    res.status(500).json({ 
      success: false,
      message: 'Failed to delete category' 
    });
  }
};

/**
 * Get category statistics for the user
 */
export const getCategoryStats = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const userId = req.user?.userId;
    if (!userId) {
      res.status(401).json({ message: 'User not authenticated' });
      return;
    }

    const stats = await Category.aggregate([
      { $match: { userId: userId } },
      {
        $group: {
          _id: null,
          total: { $sum: 1 },
          active: { $sum: { $cond: ['$isActive', 1, 0] } },
          income: { $sum: { $cond: [{ $eq: ['$type', 'income'] }, 1, 0] } },
          expense: { $sum: { $cond: [{ $eq: ['$type', 'expense'] }, 1, 0] } },
          both: { $sum: { $cond: [{ $eq: ['$type', 'both'] }, 1, 0] } },
          office: { $sum: { $cond: [{ $eq: ['$division', 'Office'] }, 1, 0] } },
          personal: { $sum: { $cond: [{ $eq: ['$division', 'Personal'] }, 1, 0] } },
          shared: { $sum: { $cond: [{ $eq: ['$division', 'Both'] }, 1, 0] } }
        }
      }
    ]);

    const result = stats.length > 0 ? stats[0] : {
      total: 0,
      active: 0,
      income: 0,
      expense: 0,
      both: 0,
      office: 0,
      personal: 0,
      shared: 0
    };

    res.json({
      success: true,
      data: result
    });
  } catch (error) {
    console.error('Get category stats error:', error);
    res.status(500).json({ 
      success: false,
      message: 'Failed to retrieve category statistics' 
    });
  }
};

/**
 * Get category spending breakdown with transaction data
 */
export const getCategoryBreakdown = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const userId = req.user?.userId;
    if (!userId) {
      res.status(401).json({ message: 'User not authenticated' });
      return;
    }

    const { period = 'month', division, startDate, endDate } = req.query;
    
    // Calculate date range
    let dateFilter: any = {};
    const now = new Date();
    
    if (startDate && endDate) {
      dateFilter = {
        createdAt: {
          $gte: new Date(startDate as string),
          $lte: new Date(endDate as string)
        }
      };
    } else {
      switch (period) {
        case 'week':
          const weekStart = new Date(now.getFullYear(), now.getMonth(), now.getDate() - now.getDay());
          dateFilter = { createdAt: { $gte: weekStart } };
          break;
        case 'year':
          const yearStart = new Date(now.getFullYear(), 0, 1);
          dateFilter = { createdAt: { $gte: yearStart } };
          break;
        default: // month
          const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
          dateFilter = { createdAt: { $gte: monthStart } };
      }
    }

    // Build match filter
    const matchFilter: any = {
      userId: userId,
      ...dateFilter
    };

    if (division && division !== 'all') {
      matchFilter.division = division;
    }

    const Transaction = require('../models/Transaction');
    
    const breakdown = await Transaction.aggregate([
      { $match: matchFilter },
      {
        $group: {
          _id: '$category',
          totalAmount: { $sum: '$amount' },
          transactionCount: { $sum: 1 },
          avgAmount: { $avg: '$amount' },
          lastTransaction: { $max: '$createdAt' }
        }
      },
      {
        $lookup: {
          from: 'categories',
          localField: '_id',
          foreignField: '_id',
          as: 'categoryInfo'
        }
      },
      {
        $unwind: {
          path: '$categoryInfo',
          preserveNullAndEmptyArrays: true
        }
      },
      {
        $project: {
          categoryId: '$_id',
          categoryName: { $ifNull: ['$categoryInfo.name', 'Uncategorized'] },
          categoryColor: { $ifNull: ['$categoryInfo.color', '#6B7280'] },
          division: { $ifNull: ['$categoryInfo.division', 'Personal'] },
          totalAmount: 1,
          transactionCount: 1,
          avgAmount: { $round: ['$avgAmount', 2] },
          lastTransaction: 1
        }
      },
      { $sort: { totalAmount: -1 } }
    ]);

    // Calculate totals
    const totals = breakdown.reduce((acc: { totalAmount: number; totalTransactions: number }, item: any) => {
      acc.totalAmount += item.totalAmount;
      acc.totalTransactions += item.transactionCount;
      return acc;
    }, { totalAmount: 0, totalTransactions: 0 });

    // Add percentage to each category
    const enrichedBreakdown = breakdown.map((item: any) => ({
      ...item,
      percentage: totals.totalAmount > 0 ? Math.round((item.totalAmount / totals.totalAmount) * 100) : 0
    }));

    res.json({
      success: true,
      data: {
        breakdown: enrichedBreakdown,
        totals,
        period: period as string,
        division: division as string || 'all'
      }
    });
  } catch (error) {
    console.error('Get category breakdown error:', error);
    res.status(500).json({ 
      success: false,
      message: 'Failed to get category breakdown' 
    });
  }
};

/**
 * Get category trends over time
 */
export const getCategoryTrends = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const userId = req.user?.userId;
    if (!userId) {
      res.status(401).json({ message: 'User not authenticated' });
      return;
    }

    const { categoryId, period = 'month', months = 6 } = req.query;
    
    if (!categoryId) {
      res.status(400).json({ message: 'Category ID is required' });
      return;
    }

    const Transaction = require('../models/Transaction');
    const monthsNum = parseInt(months as string) || 6;
    
    // Calculate date range
    const now = new Date();
    const startDate = new Date(now.getFullYear(), now.getMonth() - monthsNum + 1, 1);

    const trends = await Transaction.aggregate([
      {
        $match: {
          userId: userId,
          category: categoryId,
          createdAt: { $gte: startDate }
        }
      },
      {
        $group: {
          _id: {
            year: { $year: '$createdAt' },
            month: { $month: '$createdAt' }
          },
          totalAmount: { $sum: '$amount' },
          transactionCount: { $sum: 1 },
          avgAmount: { $avg: '$amount' }
        }
      },
      {
        $project: {
          year: '$_id.year',
          month: '$_id.month',
          totalAmount: 1,
          transactionCount: 1,
          avgAmount: { $round: ['$avgAmount', 2] },
          date: {
            $dateFromParts: {
              year: '$_id.year',
              month: '$_id.month',
              day: 1
            }
          }
        }
      },
      { $sort: { date: 1 } }
    ]);

    // Get category info
    const category = await Category.findOne({ _id: categoryId, userId });

    res.json({
      success: true,
      data: {
        categoryId,
        categoryName: category?.name || 'Unknown',
        trends,
        period: period as string,
        months: monthsNum
      }
    });
  } catch (error) {
    console.error('Get category trends error:', error);
    res.status(500).json({ 
      success: false,
      message: 'Failed to get category trends' 
    });
  }
};

/**
 * Get division comparison analytics
 */
export const getDivisionComparison = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const userId = req.user?.userId;
    if (!userId) {
      res.status(401).json({ message: 'User not authenticated' });
      return;
    }

    const { period = 'month' } = req.query;
    
    // Calculate date range
    let dateFilter: any = {};
    const now = new Date();
    
    switch (period) {
      case 'week':
        const weekStart = new Date(now.getFullYear(), now.getMonth(), now.getDate() - now.getDay());
        dateFilter = { createdAt: { $gte: weekStart } };
        break;
      case 'year':
        const yearStart = new Date(now.getFullYear(), 0, 1);
        dateFilter = { createdAt: { $gte: yearStart } };
        break;
      default: // month
        const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
        dateFilter = { createdAt: { $gte: monthStart } };
    }

    const Transaction = require('../models/Transaction');
    
    const comparison = await Transaction.aggregate([
      {
        $match: {
          userId: userId,
          ...dateFilter
        }
      },
      {
        $lookup: {
          from: 'categories',
          localField: 'category',
          foreignField: '_id',
          as: 'categoryInfo'
        }
      },
      {
        $unwind: {
          path: '$categoryInfo',
          preserveNullAndEmptyArrays: true
        }
      },
      {
        $group: {
          _id: { $ifNull: ['$categoryInfo.division', 'Personal'] },
          totalAmount: { $sum: '$amount' },
          transactionCount: { $sum: 1 },
          avgTransaction: { $avg: '$amount' },
          categories: { $addToSet: '$categoryInfo.name' }
        }
      },
      {
        $project: {
          division: '$_id',
          totalAmount: 1,
          transactionCount: 1,
          avgTransaction: { $round: ['$avgTransaction', 2] },
          categoryCount: { $size: { $ifNull: ['$categories', []] } }
        }
      },
      { $sort: { totalAmount: -1 } }
    ]);

    // Calculate totals and percentages
    const grandTotal = comparison.reduce((sum: number, item: any) => sum + item.totalAmount, 0);
    const enrichedComparison = comparison.map((item: any) => ({
      ...item,
      percentage: grandTotal > 0 ? Math.round((item.totalAmount / grandTotal) * 100) : 0
    }));

    res.json({
      success: true,
      data: {
        comparison: enrichedComparison,
        grandTotal,
        period: period as string
      }
    });
  } catch (error) {
    console.error('Get division comparison error:', error);
    res.status(500).json({ 
      success: false,
      message: 'Failed to get division comparison' 
    });
  }
};