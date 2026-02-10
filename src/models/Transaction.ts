import mongoose, { Document, Schema } from 'mongoose';

export interface ITransaction extends Document {
  userId: mongoose.Types.ObjectId;
  type: 'income' | 'expense';
  amount: number;
  description: string;
  categoryId: string;  // Changed from ObjectId to string for category names
  division: 'office' | 'personal';
  accountId: mongoose.Types.ObjectId;
  date: Date;
  createdAt: Date;
  updatedAt: Date;
  editableUntil: Date;
  isEditable: boolean;
}

const transactionSchema = new Schema<ITransaction>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'User ID is required'],
      index: true
    },
    type: {
      type: String,
      enum: ['income', 'expense'],
      required: [true, 'Transaction type is required']
    },
    amount: {
      type: Number,
      required: [true, 'Amount is required'],
      min: [0.01, 'Amount must be greater than 0']
    },
    description: {
      type: String,
      trim: true,
      maxlength: [200, 'Description cannot be more than 200 characters']
    },
    categoryId: {
      type: String,  // Changed from ObjectId to String
      required: [true, 'Category is required'],
      trim: true,
      maxlength: [100, 'Category name cannot be more than 100 characters'],
      index: true
    },
    division: {
      type: String,
      enum: ['office', 'personal'],
      required: [true, 'Division is required'],
      index: true
    },
    accountId: {
      type: Schema.Types.ObjectId,
      ref: 'Account',
      required: [true, 'Account is required'],
      index: true
    },
    date: {
      type: Date,
      required: [true, 'Transaction date is required'],
      index: true
    },
    editableUntil: {
      type: Date,
      index: true
    }
  },
  {
    timestamps: true,
    toJSON: { virtuals: true }
  }
);

// Indexes for optimized queries
transactionSchema.index({ userId: 1, date: -1 });
transactionSchema.index({ userId: 1, type: 1, date: -1 });
transactionSchema.index({ userId: 1, categoryId: 1, date: -1 });
transactionSchema.index({ userId: 1, division: 1, date: -1 });
transactionSchema.index({ userId: 1, accountId: 1, date: -1 });
transactionSchema.index({ editableUntil: 1 });
transactionSchema.index({ description: 'text' }); // For text search

// Compound indexes for complex queries
transactionSchema.index({
  userId: 1,
  categoryId: 1,
  division: 1,
  date: -1
});

// Virtual for checking if transaction is editable
transactionSchema.virtual('isEditable').get(function () {
  return new Date() <= this.editableUntil;
});

// Virtual for formatted amount
transactionSchema.virtual('formattedAmount').get(function () {
  const symbol = this.type === 'income' ? '+' : '-';
  const amount = new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR'
  }).format(this.amount);
  return `${symbol}${amount}`;
});

// Pre-save middleware to calculate editableUntil (12 hours from creation)
transactionSchema.pre('save', function () {
  if (this.isNew) {
    const twelveHours = 12 * 60 * 60 * 1000; // 12 hours in milliseconds
    this.editableUntil = new Date(Date.now() + twelveHours);
  }
});

// Static method to check if transaction can be edited
transactionSchema.statics.canEdit = function (transaction: ITransaction): boolean {
  return new Date() <= transaction.editableUntil;
};

export const Transaction = mongoose.model<ITransaction>('Transaction', transactionSchema);