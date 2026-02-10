import { Request, Response } from 'express';
import { User, IUser } from '../models';
import AuthMiddleware from '../middleware/auth';
import { validationResult } from 'express-validator';

interface AuthRequest extends Request {
  user?: IUser;
  userId?: string;
}

class AuthController {
  // Register new user
  static async register(req: Request, res: Response): Promise<void> {
    try {
      // Check for validation errors
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        res.status(400).json({
          success: false,
          error: {
            code: 'VALIDATION_ERROR',
            message: 'Validation failed',
            details: errors.array()
          }
        });
        return;
      }

      const { name, email, phone, password } = req.body;

      // Check if user already exists
      const existingUser = await User.findOne({
        $or: [{ email }, { phone }]
      });

      if (existingUser) {
        res.status(409).json({
          success: false,
          error: {
            code: 'USER_EXISTS',
            message: existingUser.email === email
              ? 'User with this email already exists'
              : 'User with this phone number already exists'
          }
        });
        return;
      }

      // Split name into firstName and lastName
      const nameParts = name.trim().split(' ');
      const firstName = nameParts[0] || '';
      const lastName = nameParts.slice(1).join(' ') || nameParts[0] || ''; // Use firstName as lastName if single name

      // Create new user
      const user = new User({
        firstName,
        lastName,
        email: email.toLowerCase().trim(),
        phone: phone.trim(),
        password // Will be hashed by the pre-save middleware
      });

      await user.save();

      // Generate JWT token
      const token = AuthMiddleware.generateToken(user);

      // Remove password from response
      const userResponse = user.toJSON();

      res.status(201).json({
        success: true,
        message: 'User registered successfully',
        data: {
          user: userResponse,
          token
        }
      });

      console.log('✅ New user registered:', user.email);

    } catch (error: any) {
      console.error('❌ Registration error:', error);

      // Handle duplicate key error
      if (error.code === 11000) {
        const field = Object.keys(error.keyPattern)[0];
        res.status(409).json({
          success: false,
          error: {
            code: 'DUPLICATE_FIELD',
            message: `${field.charAt(0).toUpperCase() + field.slice(1)} already exists`
          }
        });
        return;
      }

      res.status(500).json({
        success: false,
        error: {
          code: 'REGISTRATION_ERROR',
          message: 'Registration failed. Please try again.'
        }
      });
    }
  }

  // Login user
  static async login(req: Request, res: Response): Promise<void> {
    try {
      // Check for validation errors
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        res.status(400).json({
          success: false,
          error: {
            code: 'VALIDATION_ERROR',
            message: 'Validation failed',
            details: errors.array()
          }
        });
        return;
      }

      const { email, password } = req.body;

      // Find user and include password for comparison
      const user = await User.findOne({
        email: email.toLowerCase().trim()
      }).select('+password');

      if (!user) {
        res.status(401).json({
          success: false,
          error: {
            code: 'INVALID_CREDENTIALS',
            message: 'Invalid email or password'
          }
        });
        return;
      }

      // Compare password
      const isPasswordValid = await user.comparePassword(password);

      if (!isPasswordValid) {
        res.status(401).json({
          success: false,
          error: {
            code: 'INVALID_CREDENTIALS',
            message: 'Invalid email or password'
          }
        });
        return;
      }

      // Generate JWT token
      const token = AuthMiddleware.generateToken(user);

      // Remove password from response
      const userResponse = user.toJSON();

      res.status(200).json({
        success: true,
        message: 'Login successful',
        data: {
          user: userResponse,
          token
        }
      });

      console.log('✅ User logged in:', user.email);

    } catch (error: any) {
      console.error('❌ Login error:', error);
      res.status(500).json({
        success: false,
        error: {
          code: 'LOGIN_ERROR',
          message: 'Login failed. Please try again.'
        }
      });
    }
  }

  // Get user profile
  static async getProfile(req: AuthRequest, res: Response): Promise<void> {
    try {
      const user = req.user;

      if (!user) {
        res.status(401).json({
          success: false,
          error: {
            code: 'UNAUTHORIZED',
            message: 'User not authenticated'
          }
        });
        return;
      }

      res.status(200).json({
        success: true,
        data: {
          user: user.toJSON()
        }
      });

    } catch (error: any) {
      console.error('❌ Get profile error:', error);
      res.status(500).json({
        success: false,
        error: {
          code: 'PROFILE_ERROR',
          message: 'Failed to fetch profile'
        }
      });
    }
  }

  // Update user profile
  static async updateProfile(req: AuthRequest, res: Response): Promise<void> {
    try {
      const user = req.user;
      const { name, phone } = req.body;

      if (!user) {
        res.status(401).json({
          success: false,
          error: {
            code: 'UNAUTHORIZED',
            message: 'User not authenticated'
          }
        });
        return;
      }

      // Update allowed fields
      const updateData: any = {};
      if (name && name.trim()) {
        // Split name into firstName and lastName
        const nameParts = name.trim().split(' ');
        updateData.firstName = nameParts[0] || '';
        updateData.lastName = nameParts.slice(1).join(' ') || nameParts[0] || '';
      }
      if (phone && phone.trim()) {
        // Check if phone number is already taken by another user
        const existingUser = await User.findOne({
          phone: phone.trim(),
          _id: { $ne: user._id }
        });

        if (existingUser) {
          res.status(409).json({
            success: false,
            error: {
              code: 'PHONE_EXISTS',
              message: 'Phone number already exists'
            }
          });
          return;
        }

        updateData.phone = phone.trim();
      }

      // Update user
      const updatedUser = await User.findByIdAndUpdate(
        user._id,
        updateData,
        { new: true, runValidators: true }
      );

      if (!updatedUser) {
        res.status(404).json({
          success: false,
          error: {
            code: 'USER_NOT_FOUND',
            message: 'User not found'
          }
        });
        return;
      }

      res.status(200).json({
        success: true,
        message: 'Profile updated successfully',
        data: {
          user: updatedUser.toJSON()
        }
      });

      console.log('✅ Profile updated for user:', updatedUser.email);

    } catch (error: any) {
      console.error('❌ Update profile error:', error);

      // Handle duplicate key error
      if (error.code === 11000) {
        const field = Object.keys(error.keyPattern)[0];
        res.status(409).json({
          success: false,
          error: {
            code: 'DUPLICATE_FIELD',
            message: `${field.charAt(0).toUpperCase() + field.slice(1)} already exists`
          }
        });
        return;
      }

      res.status(500).json({
        success: false,
        error: {
          code: 'UPDATE_ERROR',
          message: 'Failed to update profile'
        }
      });
    }
  }

  // Change password
  static async changePassword(req: AuthRequest, res: Response): Promise<void> {
    try {
      const user = req.user;
      const { currentPassword, newPassword } = req.body;

      if (!user) {
        res.status(401).json({
          success: false,
          error: {
            code: 'UNAUTHORIZED',
            message: 'User not authenticated'
          }
        });
        return;
      }

      // Get user with password
      const userWithPassword = await User.findById(user._id).select('+password');

      if (!userWithPassword) {
        res.status(404).json({
          success: false,
          error: {
            code: 'USER_NOT_FOUND',
            message: 'User not found'
          }
        });
        return;
      }

      // Verify current password
      const isCurrentPasswordValid = await userWithPassword.comparePassword(currentPassword);

      if (!isCurrentPasswordValid) {
        res.status(401).json({
          success: false,
          error: {
            code: 'INVALID_PASSWORD',
            message: 'Current password is incorrect'
          }
        });
        return;
      }

      // Update password (will be hashed by pre-save middleware)
      userWithPassword.password = newPassword;
      await userWithPassword.save();

      res.status(200).json({
        success: true,
        message: 'Password changed successfully'
      });

      console.log('✅ Password changed for user:', user.email);

    } catch (error: any) {
      console.error('❌ Change password error:', error);
      res.status(500).json({
        success: false,
        error: {
          code: 'PASSWORD_CHANGE_ERROR',
          message: 'Failed to change password'
        }
      });
    }
  }

  // Logout user (optional - mainly for cleanup)
  static async logout(req: AuthRequest, res: Response): Promise<void> {
    try {
      // In JWT-based auth, logout is mainly handled on client-side
      // Here we can add token blacklisting logic if needed

      res.status(200).json({
        success: true,
        message: 'Logout successful'
      });

      console.log('✅ User logged out');

    } catch (error: any) {
      console.error('❌ Logout error:', error);
      res.status(500).json({
        success: false,
        error: {
          code: 'LOGOUT_ERROR',
          message: 'Logout failed'
        }
      });
    }
  }
}

export default AuthController;