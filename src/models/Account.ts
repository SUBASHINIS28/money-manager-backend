import mongoose, { Document, Schema } from 'mongoose';

export interface IAccount extends Document {
  userId: mongoose.Types.ObjectId;
  name: string;
  type: 'cash' | 'bank' | 'wallet' | 'credit_card' | 'other';
  balance: number;
  createdAt: Date;
  updatedAt: Date;
}

const accountSchema = new Schema<IAccount>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'User ID is required'],
      index: true
    },
    name: {
      type: String,
      required: [true, 'Account name is required'],
      trim: true,
      maxlength: [100, 'Account name cannot be more than 100 characters']
    },
    type: {
      type: String,
      enum: ['cash', 'bank', 'wallet', 'credit_card', 'other'],
      required: [true, 'Account type is required'],
      default: 'cash'
    },
    balance: {
      type: Number,
      required: true,
      default: 0,
      min: [0, 'Account balance cannot be negative']
    }
  },
  {
    timestamps: true,
    toJSON: { virtuals: true }
  }
);

// Indexes for optimized queries
accountSchema.index({ userId: 1, createdAt: -1 });
accountSchema.index({ userId: 1, type: 1 });
accountSchema.index({ userId: 1, balance: -1 });

// Virtual for formatted balance
accountSchema.virtual('formattedBalance').get(function() {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR'
  }).format(this.balance);
});

// Ensure unique account names per user
accountSchema.index({ userId: 1, name: 1 }, { unique: true });

export const Account = mongoose.model<IAccount>('Account', accountSchema);