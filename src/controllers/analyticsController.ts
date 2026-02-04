import { Request, Response } from 'express';
import {
  startOfWeek,
  endOfWeek,
  startOfMonth,
  endOfMonth,
  startOfYear,
  endOfYear,
  subMonths,
  subDays,
  subYears,
  format
} from 'date-fns';
import { Transaction, Account } from '../models/index';

export const getDashboardData = async (req: Request, res: Response) => {
  try {
    const userId = req.userId;
    const { period = 'month' } = req.query;

    // Determine date range based on period
    let startDate: Date;
    let endDate: Date;
    const now = new Date();

    switch (period) {
      case 'week':
        startDate = startOfWeek(now);
        endDate = endOfWeek(now);
        break;
      case 'year':
        startDate = startOfYear(now);
        endDate = endOfYear(now);
        break;
      case 'month':
      default:
        startDate = startOfMonth(now);
        endDate = endOfMonth(now);
        break;
    }

    // Get total income and expenses for the period
    const incomeResult = await Transaction.aggregate([
      {
        $match: {
          userId,
          type: 'income',
          date: { $gte: startDate, $lte: endDate }
        }
      },
      {
        $group: {
          _id: null,
          total: { $sum: '$amount' }
        }
      }
    ]);

    const expenseResult = await Transaction.aggregate([
      {
        $match: {
          userId,
          type: 'expense',
          date: { $gte: startDate, $lte: endDate }
        }
      },
      {
        $group: {
          _id: null,
          total: { $sum: '$amount' }
        }
      }
    ]);

    // Get account balances
    const accounts = await Account.find({ userId });
    const totalBalance = accounts.reduce((sum: number, account: any) => sum + account.balance, 0);

    // Get transaction count for the period
    const transactionCount = await Transaction.countDocuments({
      userId,
      date: { $gte: startDate, $lte: endDate }
    });

    // Get category-wise breakdown for the period
    const categoryBreakdown = await Transaction.aggregate([
      {
        $match: {
          userId,
          date: { $gte: startDate, $lte: endDate }
        }
      },
      {
        $lookup: {
          from: 'categories',
          localField: 'categoryId',
          foreignField: '_id',
          as: 'category'
        }
      },
      {
        $unwind: '$category'
      },
      {
        $group: {
          _id: {
            categoryName: '$category.name',
            type: '$type'
          },
          total: { $sum: '$amount' },
          count: { $sum: 1 }
        }
      },
      {
        $sort: { total: -1 }
      }
    ]);

    // Get recent transactions (last 5)
    const recentTransactions = await Transaction.find({ userId })
      .populate('categoryId', 'name type')
      .populate('accountId', 'name')
      .sort({ createdAt: -1 })
      .limit(5)
      .lean();

    const totalIncome = incomeResult[0]?.total || 0;
    const totalExpenses = expenseResult[0]?.total || 0;
    const netAmount = totalIncome - totalExpenses;

    const dashboardData = {
      period,
      dateRange: {
        start: startDate,
        end: endDate
      },
      totals: {
        income: totalIncome,
        expenses: totalExpenses,
        net: netAmount,
        balance: totalBalance,
        transactions: transactionCount
      },
      categoryBreakdown,
      recentTransactions,
      accounts: accounts.map((acc: any) => ({
        id: acc._id,
        name: acc.name,
        type: acc.type,
        balance: acc.balance
      }))
    };

    res.json({ success: true, data: dashboardData });
  } catch (error) {
    console.error('Dashboard data error:', error);
    res.status(500).json({
      success: false,
      error: {
        code: 'ANALYTICS_ERROR',
        message: 'Failed to get dashboard data'
      }
    });
  }
};

export const getTrendAnalysis = async (req: Request, res: Response) => {
  try {
    const userId = req.user?._id?.toString();
    const { period = 'month', months = 6 } = req.query;

    const now = new Date();
    const trends = [];

    for (let i = Number(months) - 1; i >= 0; i--) {
      let startDate: Date;
      let endDate: Date;
      let label: string;

      if (period === 'month') {
        const monthDate = subMonths(now, i);
        startDate = startOfMonth(monthDate);
        endDate = endOfMonth(monthDate);
        label = format(monthDate, 'MMM yyyy');
      } else if (period === 'week') {
        const weekDate = subDays(now, i * 7);
        startDate = startOfWeek(weekDate);
        endDate = endOfWeek(weekDate);
        label = format(weekDate, 'MMM dd');
      } else {
        const yearDate = subYears(now, i);
        startDate = startOfYear(yearDate);
        endDate = endOfYear(yearDate);
        label = format(yearDate, 'yyyy');
      }

      const periodData = await Transaction.aggregate([
        {
          $match: {
            userId,
            date: { $gte: startDate, $lte: endDate }
          }
        },
        {
          $group: {
            _id: '$type',
            total: { $sum: '$amount' },
            count: { $sum: 1 }
          }
        }
      ]);

      const income = periodData.find((item: any) => item._id === 'income')?.total || 0;
      const expenses = periodData.find((item: any) => item._id === 'expense')?.total || 0;

      trends.push({
        period: label,
        income,
        expenses,
        net: income - expenses,
        transactionCount: periodData.reduce((sum: number, item: any) => sum + item.count, 0)
      });
    }

    res.json({
      success: true,
      data: {
        trends,
        summary: {
          totalPeriods: trends.length,
          averageIncome: trends.reduce((sum, t) => sum + t.income, 0) / trends.length,
          averageExpenses: trends.reduce((sum, t) => sum + t.expenses, 0) / trends.length
        }
      }
    });
  } catch (error) {
    console.error('Trend analysis error:', error);
    res.status(500).json({
      success: false,
      error: {
        code: 'ANALYTICS_ERROR',
        message: 'Failed to get trend analysis'
      }
    });
  }
};

export const getCategoryAnalysis = async (req: Request, res: Response) => {
  try {
    const userId = req.user?._id?.toString();
    const { period = 'month' } = req.query;

    let startDate: Date;
    let endDate: Date;
    const now = new Date();

    switch (period) {
      case 'week':
        startDate = startOfWeek(now);
        endDate = endOfWeek(now);
        break;
      case 'year':
        startDate = startOfYear(now);
        endDate = endOfYear(now);
        break;
      case 'month':
      default:
        startDate = startOfMonth(now);
        endDate = endOfMonth(now);
        break;
    }

    // Get comprehensive category analysis
    const categoryAnalysis = await Transaction.aggregate([
      {
        $match: {
          userId,
          date: { $gte: startDate, $lte: endDate }
        }
      },
      {
        $lookup: {
          from: 'categories',
          localField: 'categoryId',
          foreignField: '_id',
          as: 'category'
        }
      },
      {
        $unwind: '$category'
      },
      {
        $group: {
          _id: {
            categoryId: '$categoryId',
            categoryName: '$category.name',
            categoryType: '$category.type',
            type: '$type'
          },
          totalAmount: { $sum: '$amount' },
          transactionCount: { $sum: 1 },
          averageAmount: { $avg: '$amount' },
          minAmount: { $min: '$amount' },
          maxAmount: { $max: '$amount' }
        }
      },
      {
        $group: {
          _id: {
            categoryId: '$_id.categoryId',
            categoryName: '$_id.categoryName',
            categoryType: '$_id.categoryType'
          },
          income: {
            $sum: {
              $cond: [
                { $eq: ['$_id.type', 'income'] },
                '$totalAmount',
                0
              ]
            }
          },
          expenses: {
            $sum: {
              $cond: [
                { $eq: ['$_id.type', 'expense'] },
                '$totalAmount',
                0
              ]
            }
          },
          totalTransactions: { $sum: '$transactionCount' },
          averageTransaction: { $avg: '$averageAmount' }
        }
      },
      {
        $addFields: {
          netAmount: { $subtract: ['$income', '$expenses'] },
          dominantType: {
            $cond: [
              { $gt: ['$income', '$expenses'] },
              'income',
              'expense'
            ]
          }
        }
      },
      {
        $sort: { totalTransactions: -1 }
      }
    ]);

    res.json({
      success: true,
      data: {
        categories: categoryAnalysis,
        summary: {
          totalCategories: categoryAnalysis.length,
          mostActive: categoryAnalysis[0] || null,
          period: {
            start: startDate,
            end: endDate,
            type: period
          }
        }
      }
    });
  } catch (error) {
    console.error('Category analysis error:', error);
    res.status(500).json({
      success: false,
      error: {
        code: 'ANALYTICS_ERROR',
        message: 'Failed to get category analysis'
      }
    });
  }
};

export const getAccountAnalysis = async (req: Request, res: Response) => {
  try {
    const userId = req.user?._id?.toString();

    // Get detailed account analysis with transaction data
    const accountAnalysis = await Account.aggregate([
      {
        $match: { userId }
      },
      {
        $lookup: {
          from: 'transactions',
          localField: '_id',
          foreignField: 'accountId',
          as: 'transactions'
        }
      },
      {
        $addFields: {
          transactionCount: { $size: '$transactions' },
          totalInflow: {
            $sum: {
              $map: {
                input: {
                  $filter: {
                    input: '$transactions',
                    cond: { $eq: ['$$this.type', 'income'] }
                  }
                },
                as: 'transaction',
                in: '$$transaction.amount'
              }
            }
          },
          totalOutflow: {
            $sum: {
              $map: {
                input: {
                  $filter: {
                    input: '$transactions',
                    cond: { $eq: ['$$this.type', 'expense'] }
                  }
                },
                as: 'transaction',
                in: '$$transaction.amount'
              }
            }
          }
        }
      },
      {
        $addFields: {
          netFlow: { $subtract: ['$totalInflow', '$totalOutflow'] },
          utilizationRate: {
            $cond: [
              { $gt: ['$balance', 0] },
              { $divide: ['$totalOutflow', '$balance'] },
              0
            ]
          }
        }
      },
      {
        $sort: { balance: -1 }
      }
    ]);

    const totalBalance = accountAnalysis.reduce((sum, acc) => sum + acc.balance, 0);
    const totalTransactions = accountAnalysis.reduce((sum, acc) => sum + acc.transactionCount, 0);

    res.json({
      success: true,
      data: {
        accounts: accountAnalysis,
        summary: {
          totalAccounts: accountAnalysis.length,
          totalBalance,
          totalTransactions,
          averageBalance: totalBalance / (accountAnalysis.length || 1),
          mostActive: accountAnalysis.reduce((max, acc) => 
            acc.transactionCount > (max.transactionCount || 0) ? acc : max, {}
          )
        }
      }
    });
  } catch (error) {
    console.error('Account analysis error:', error);
    res.status(500).json({
      success: false,
      error: {
        code: 'ANALYTICS_ERROR',
        message: 'Failed to get account analysis'
      }
    });
  }
};

export const getMonthlyReport = async (req: Request, res: Response) => {
  try {
    const userId = req.user?._id?.toString();
    const { month, year } = req.query;
    
    const targetDate = new Date(Number(year) || new Date().getFullYear(), Number(month) - 1 || new Date().getMonth(), 1);
    const startDate = startOfMonth(targetDate);
    const endDate = endOfMonth(targetDate);

    // Get daily breakdown for the month
    const dailyBreakdown = await Transaction.aggregate([
      {
        $match: {
          userId,
          date: { $gte: startDate, $lte: endDate }
        }
      },
      {
        $group: {
          _id: { $dayOfMonth: '$date' },
          income: {
            $sum: {
              $cond: [
                { $eq: ['$type', 'income'] },
                '$amount',
                0
              ]
            }
          },
          expenses: {
            $sum: {
              $cond: [
                { $eq: ['$type', 'expense'] },
                '$amount',
                0
              ]
            }
          },
          transactionCount: { $sum: 1 }
        }
      },
      {
        $sort: { '_id': 1 }
      }
    ]);

    // Fill in missing days with zeros
    const daysInMonth = endDate.getDate();
    const dailyData = [];
    
    for (let day = 1; day <= daysInMonth; day++) {
      const dayData = dailyBreakdown.find((item: any) => item._id === day);
      dailyData.push({
        day,
        income: dayData?.income || 0,
        expenses: dayData?.expenses || 0,
        net: (dayData?.income || 0) - (dayData?.expenses || 0),
        transactionCount: dayData?.transactionCount || 0
      });
    }

    // Get category breakdown for the month
    const categoryBreakdown = await Transaction.aggregate([
      {
        $match: {
          userId,
          date: { $gte: startDate, $lte: endDate }
        }
      },
      {
        $lookup: {
          from: 'categories',
          localField: 'categoryId',
          foreignField: '_id',
          as: 'category'
        }
      },
      {
        $unwind: '$category'
      },
      {
        $group: {
          _id: {
            categoryName: '$category.name',
            type: '$type'
          },
          total: { $sum: '$amount' },
          count: { $sum: 1 }
        }
      },
      {
        $sort: { total: -1 }
      }
    ]);

    const monthSummary = dailyData.reduce(
      (summary, day) => ({
        totalIncome: summary.totalIncome + day.income,
        totalExpenses: summary.totalExpenses + day.expenses,
        totalTransactions: summary.totalTransactions + day.transactionCount
      }),
      { totalIncome: 0, totalExpenses: 0, totalTransactions: 0 }
    );

    res.json({
      success: true,
      data: {
        monthName: format(startDate, 'MMMM yyyy'),
        period: {
          start: startDate,
          end: endDate
        },
        summary: {
          ...monthSummary,
          netAmount: monthSummary.totalIncome - monthSummary.totalExpenses,
          averageDaily: {
            income: monthSummary.totalIncome / daysInMonth,
            expenses: monthSummary.totalExpenses / daysInMonth
          }
        },
        dailyBreakdown: dailyData,
        categoryBreakdown
      }
    });
  } catch (error) {
    console.error('Monthly report error:', error);
    res.status(500).json({
      success: false,
      error: {
        code: 'ANALYTICS_ERROR',
        message: 'Failed to get monthly report'
      }
    });
  }
};