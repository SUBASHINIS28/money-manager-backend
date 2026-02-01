import { Request, Response } from 'express';
import { User, IUser } from '../models/User';

interface AuthenticatedRequest extends Request {
  user?: IUser;
  userId?: string;
}

// Get user settings
export const getUserSettings = async (req: AuthenticatedRequest, res: Response) => {
  try {
    const userId = req.userId;
    
    if (!userId) {
      return res.status(401).json({ 
        success: false, 
        message: 'User not authenticated' 
      });
    }
    
    const user = await User.findById(userId).select('settings firstName lastName email');
    if (!user) {
      return res.status(404).json({ 
        success: false, 
        message: 'User not found' 
      });
    }

    // Default settings if none exist
    const defaultSettings = {
      theme: 'system',
      currency: 'USD',
      notifications: {
        email: true,
        push: true,
        transactions: true,
        reports: false
      },
      privacy: {
        profileVisibility: 'private',
        dataSharing: false
      }
    };

    const settings = {
      ...defaultSettings,
      ...user.settings
    };

    return res.json({
      success: true,
      data: {
        settings,
        profile: {
          firstName: user.firstName,
          lastName: user.lastName,
          email: user.email
        }
      }
    });
  } catch (error) {
    console.error('Error fetching user settings:', error);
    return res.status(500).json({ 
      success: false, 
      message: 'Failed to fetch user settings' 
    });
  }
};

// Update user settings
export const updateUserSettings = async (req: AuthenticatedRequest, res: Response) => {
  try {
    const userId = req.userId;
    const { settings } = req.body;

    if (!userId) {
      return res.status(401).json({ 
        success: false, 
        message: 'User not authenticated' 
      });
    }

    // Validate settings structure
    const validThemes = ['light', 'dark', 'system'];
    const validCurrencies = ['USD', 'EUR', 'GBP', 'INR', 'JPY', 'CAD', 'AUD'];

    if (settings.theme && !validThemes.includes(settings.theme)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid theme selection'
      });
    }

    if (settings.currency && !validCurrencies.includes(settings.currency)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid currency selection'
      });
    }

    // Update user settings
    const updatedUser = await User.findByIdAndUpdate(
      userId,
      { 
        $set: { 
          settings: {
            ...settings,
            updatedAt: new Date()
          }
        }
      },
      { 
        new: true, 
        upsert: false 
      }
    ).select('settings');

    if (!updatedUser) {
      return res.status(404).json({ 
        success: false, 
        message: 'User not found' 
      });
    }

    return res.json({
      success: true,
      data: {
        settings: updatedUser.settings,
        message: 'Settings updated successfully'
      }
    });
  } catch (error) {
    console.error('Error updating user settings:', error);
    return res.status(500).json({ 
      success: false, 
      message: 'Failed to update user settings' 
    });
  }
};

// Update user profile
export const updateUserProfile = async (req: AuthenticatedRequest, res: Response) => {
  try {
    const userId = req.userId;
    const { firstName, lastName, phone, location, bio } = req.body;

    if (!userId) {
      return res.status(401).json({ 
        success: false, 
        message: 'User not authenticated' 
      });
    }

    // Validation
    if (!firstName || !lastName) {
      return res.status(400).json({
        success: false,
        message: 'First name and last name are required'
      });
    }

    if (firstName.length < 2 || lastName.length < 2) {
      return res.status(400).json({
        success: false,
        message: 'Names must be at least 2 characters long'
      });
    }

    // Validate phone format if provided
    if (phone && !/^[\+]?[1-9][\d]{0,15}$/.test(phone.replace(/[\s\-\(\)]/g, ''))) {
      return res.status(400).json({
        success: false,
        message: 'Invalid phone number format'
      });
    }

    // Update user profile
    const updateData: any = {
      firstName: firstName.trim(),
      lastName: lastName.trim(),
      updatedAt: new Date()
    };

    // Add optional fields if provided
    if (phone) updateData.phone = phone.trim();
    if (location) updateData.location = location.trim();
    if (bio !== undefined) updateData.bio = bio.trim();

    const updatedUser = await User.findByIdAndUpdate(
      userId,
      { $set: updateData },
      { 
        new: true, 
        upsert: false 
      }
    ).select('firstName lastName email phone location bio');

    if (!updatedUser) {
      return res.status(404).json({ 
        success: false, 
        message: 'User not found' 
      });
    }

    return res.json({
      success: true,
      data: {
        profile: updatedUser,
        message: 'Profile updated successfully'
      }
    });
  } catch (error) {
    console.error('Error updating user profile:', error);
    return res.status(500).json({ 
      success: false, 
      message: 'Failed to update user profile' 
    });
  }
};

// Update notification preferences
export const updateNotificationPreferences = async (req: AuthenticatedRequest, res: Response) => {
  try {
    const userId = req.userId;
    const { notifications } = req.body;

    if (!userId) {
      return res.status(401).json({ 
        success: false, 
        message: 'User not authenticated' 
      });
    }

    // Validate notification structure
    const validNotificationKeys = ['email', 'push', 'transactions', 'reports'];
    const notificationObj: any = {};

    for (const [key, value] of Object.entries(notifications)) {
      if (!validNotificationKeys.includes(key)) {
        return res.status(400).json({
          success: false,
          message: `Invalid notification preference: ${key}`
        });
      }
      
      if (typeof value !== 'boolean') {
        return res.status(400).json({
          success: false,
          message: `Notification preference ${key} must be a boolean value`
        });
      }
      
      notificationObj[key] = value;
    }

    // Update notification preferences in settings
    const updatedUser = await User.findByIdAndUpdate(
      userId,
      { 
        $set: { 
          'settings.notifications': notificationObj,
          'settings.updatedAt': new Date()
        }
      },
      { 
        new: true, 
        upsert: false 
      }
    ).select('settings.notifications');

    if (!updatedUser) {
      return res.status(404).json({ 
        success: false, 
        message: 'User not found' 
      });
    }

    return res.json({
      success: true,
      data: {
        notifications: updatedUser.settings?.notifications,
        message: 'Notification preferences updated successfully'
      }
    });
  } catch (error) {
    console.error('Error updating notification preferences:', error);
    return res.status(500).json({ 
      success: false, 
      message: 'Failed to update notification preferences' 
    });
  }
};