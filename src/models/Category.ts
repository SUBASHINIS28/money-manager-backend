import mongoose, { Document, Schema } from 'mongoose';

export interface ICategory extends Document {
  name: string;
  type: 'income' | 'expense' | 'both';
  createdAt: Date;
}

const categorySchema = new Schema<ICategory>(
  {
    name: {
      type: String,
      required: [true, 'Category name is required'],
      trim: true,
      unique: true,
      maxlength: [50, 'Category name cannot be more than 50 characters']
    },
    type: {
      type: String,
      enum: ['income', 'expense', 'both'],
      default: 'both',
      required: true
    }
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
    toJSON: { virtuals: true }
  }
);

// Index for optimized queries
categorySchema.index({ name: 1 });
categorySchema.index({ type: 1 });

export const Category = mongoose.model<ICategory>('Category', categorySchema);

// Default categories to seed
export const defaultCategories = [
  { name: 'Food', type: 'expense' },
  { name: 'Fuel', type: 'expense' },
  { name: 'Medical', type: 'expense' },
  { name: 'Movie', type: 'expense' },
  { name: 'Loan', type: 'expense' },
  { name: 'Shopping', type: 'expense' },
  { name: 'Travel', type: 'expense' },
  { name: 'Utilities', type: 'expense' },
  { name: 'Education', type: 'expense' },
  { name: 'Entertainment', type: 'expense' },
  { name: 'Salary', type: 'income' },
  { name: 'Freelance', type: 'income' },
  { name: 'Investment', type: 'income' },
  { name: 'Business', type: 'income' },
  { name: 'Bonus', type: 'income' },
  { name: 'Gift', type: 'both' },
  { name: 'Other', type: 'both' }
] as const;