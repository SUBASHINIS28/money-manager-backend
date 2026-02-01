import mongoose, { Document, Schema } from 'mongoose';

export interface ISettings extends Document {
  userId: mongoose.Types.ObjectId;
  theme: 'light' | 'dark';
  currency: string;
  language: string;
  notifications: boolean;
  dateFormat: string;
  timeFormat: '12h' | '24h';
  updatedAt: Date;
}

const settingsSchema = new Schema<ISettings>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'User ID is required'],
      unique: true,
      index: true
    },
    theme: {
      type: String,
      enum: ['light', 'dark'],
      default: 'light'
    },
    currency: {
      type: String,
      default: 'INR',
      maxlength: [3, 'Currency code cannot be more than 3 characters']
    },
    language: {
      type: String,
      default: 'en',
      maxlength: [5, 'Language code cannot be more than 5 characters']
    },
    notifications: {
      type: Boolean,
      default: true
    },
    dateFormat: {
      type: String,
      default: 'DD/MM/YYYY',
      enum: ['DD/MM/YYYY', 'MM/DD/YYYY', 'YYYY-MM-DD']
    },
    timeFormat: {
      type: String,
      enum: ['12h', '24h'],
      default: '12h'
    }
  },
  {
    timestamps: { createdAt: false, updatedAt: true },
    toJSON: { virtuals: true }
  }
);

// Index for optimized queries
settingsSchema.index({ userId: 1 });

export const Settings = mongoose.model<ISettings>('Settings', settingsSchema);