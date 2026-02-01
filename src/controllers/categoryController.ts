import { Request, Response } from 'express';
import { Category, defaultCategories } from '../models/Category';

// Get all categories
export const getCategories = async (req: Request, res: Response): Promise<void> => {
  try {
    const { type } = req.query;

    // Build query
    const query: any = {};
    if (type && type !== 'all') {
      // If type is specified, find categories that can be used for that type
      query.$or = [
        { type: type },
        { type: 'both' }
      ];
    }

    const categories = await Category.find(query)
      .select('name type createdAt')
      .sort({ name: 1 })
      .lean();

    res.status(200).json({
      success: true,
      data: categories
    });
  } catch (error) {
    console.error('Error fetching categories:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch categories',
      error: process.env.NODE_ENV === 'development' ? error : {}
    });
  }
};

// Get category by ID
export const getCategoryById = async (req: Request, res: Response): Promise<void> => {
  try {
    const { categoryId } = req.params;

    const category = await Category.findById(categoryId).lean();

    if (!category) {
      res.status(404).json({
        success: false,
        message: 'Category not found'
      });
      return;
    }

    res.status(200).json({
      success: true,
      data: category
    });
  } catch (error) {
    console.error('Error fetching category:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch category',
      error: process.env.NODE_ENV === 'development' ? error : {}
    });
  }
};

// Seed default categories (one-time operation)
export const seedDefaultCategories = async (req: Request, res: Response): Promise<void> => {
  try {
    // Check if categories already exist
    const existingCount = await Category.countDocuments();
    
    if (existingCount > 0) {
      res.status(400).json({
        success: false,
        message: 'Categories already exist. Cannot seed default categories.'
      });
      return;
    }

    // Insert default categories
    const categories = await Category.insertMany(defaultCategories);

    res.status(201).json({
      success: true,
      message: 'Default categories seeded successfully',
      data: categories
    });
  } catch (error) {
    console.error('Error seeding categories:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to seed default categories',
      error: process.env.NODE_ENV === 'development' ? error : {}
    });
  }
};