import mongoose, { Document, Schema, Types } from 'mongoose';

export interface ICategory extends Document {
  _id: Types.ObjectId;
  name: string;
  description?: string;
  type: 'income' | 'expense' | 'both';
  color: string;
  icon: string;
  division: 'Office' | 'Personal' | 'Both';
  isActive: boolean;
  userId: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const categorySchema = new Schema<ICategory>(
  {
    name: {
      type: String,
      required: [true, 'Category name is required'],
      trim: true,
      maxlength: [50, 'Category name cannot be more than 50 characters']
    },
    description: {
      type: String,
      trim: true,
      maxlength: [200, 'Description cannot exceed 200 characters']
    },
    type: {
      type: String,
      enum: ['income', 'expense', 'both'],
      default: 'both',
      required: true
    },
    color: {
      type: String,
      required: [true, 'Category color is required'],
      match: [/^#[0-9A-F]{6}$/i, 'Invalid color format. Use hex format (#FFFFFF)']
    },
    icon: {
      type: String,
      required: [true, 'Category icon is required'],
      trim: true
    },
    division: {
      type: String,
      enum: {
        values: ['Office', 'Personal', 'Both'],
        message: 'Division must be Office, Personal, or Both'
      },
      required: [true, 'Division is required']
    },
    isActive: {
      type: Boolean,
      default: true
    },
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'User ID is required']
    }
  },
  {
    timestamps: true,
    toJSON: {
      transform: function (doc, ret: any) {
        ret.id = ret._id;
        delete ret._id;
        delete ret.__v;
        return ret;
      }
    }
  }
);

// Create compound index for user + name uniqueness
categorySchema.index({ userId: 1, name: 1 }, { unique: true });

// Create index for division-based queries
categorySchema.index({ userId: 1, division: 1, isActive: 1 });
categorySchema.index({ userId: 1, type: 1 });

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