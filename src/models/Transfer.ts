import mongoose, { Document, Schema } from 'mongoose';

export interface ITransfer extends Document {
  userId: mongoose.Types.ObjectId;
  fromAccountId: mongoose.Types.ObjectId;
  toAccountId: mongoose.Types.ObjectId;
  amount: number;
  description?: string;
  date: Date;
  createdAt: Date;
}

const transferSchema = new Schema<ITransfer>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'User ID is required'],
      index: true
    },
    fromAccountId: {
      type: Schema.Types.ObjectId,
      ref: 'Account',
      required: [true, 'From account is required'],
      index: true
    },
    toAccountId: {
      type: Schema.Types.ObjectId,
      ref: 'Account',
      required: [true, 'To account is required'],
      index: true
    },
    amount: {
      type: Number,
      required: [true, 'Transfer amount is required'],
      min: [0.01, 'Transfer amount must be greater than 0']
    },
    description: {
      type: String,
      trim: true,
      maxlength: [200, 'Description cannot be more than 200 characters'],
      default: 'Money Transfer'
    },
    date: {
      type: Date,
      required: [true, 'Transfer date is required'],
      default: Date.now,
      index: true
    }
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
    toJSON: { virtuals: true }
  }
);

// Indexes for optimized queries
transferSchema.index({ userId: 1, date: -1 });
transferSchema.index({ fromAccountId: 1, date: -1 });
transferSchema.index({ toAccountId: 1, date: -1 });

// Virtual for formatted amount
transferSchema.virtual('formattedAmount').get(function() {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR'
  }).format(this.amount);
});

// Validation to ensure from and to accounts are different
transferSchema.pre('save', function() {
  if (this.fromAccountId.equals(this.toAccountId)) {
    throw new Error('Cannot transfer to the same account');
  }
});

export const Transfer = mongoose.model<ITransfer>('Transfer', transferSchema);