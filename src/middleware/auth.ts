import jwt from 'jsonwebtoken';
import { Request, Response, NextFunction } from 'express';
import { User, IUser } from '../models/User';

// Extend Request interface to include user
declare global {
  namespace Express {
    interface Request {
      user?: IUser;
      userId?: string;
    }
  }
}

export interface JWTPayload {
  userId: string;
  email: string;
  iat?: number;
  exp?: number;
}

class AuthMiddleware {
  // Generate JWT token
  static generateToken(user: IUser): string {
    const payload: JWTPayload = {
      userId: user._id.toString(),
      email: user.email
    };

    const secret = process.env.JWT_SECRET;
    if (!secret) {
      throw new Error('JWT_SECRET is not defined in environment variables');
    }

    const expiresIn = process.env.JWT_EXPIRES_IN || '7d';

    return jwt.sign(payload, secret, { expiresIn } as jwt.SignOptions);
  }

  // Verify JWT token
  static verifyToken(token: string): JWTPayload {
    const secret = process.env.JWT_SECRET;
    if (!secret) {
      throw new Error('JWT_SECRET is not defined in environment variables');
    }

    return jwt.verify(token, secret) as JWTPayload;
  }

  // Authentication middleware
  static async authenticate(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const authHeader = req.header('Authorization');
      
      if (!authHeader) {
        res.status(401).json({
          success: false,
          error: {
            code: 'MISSING_TOKEN',
            message: 'Access denied. No token provided.'
          }
        });
        return;
      }

      const token = authHeader.replace('Bearer ', '');
      
      if (!token) {
        res.status(401).json({
          success: false,
          error: {
            code: 'INVALID_TOKEN_FORMAT',
            message: 'Access denied. Invalid token format.'
          }
        });
        return;
      }

      // Verify token
      const decoded = AuthMiddleware.verifyToken(token);
      
      // Get user from database
      const user = await User.findById(decoded.userId).select('-password');
      
      if (!user) {
        res.status(401).json({
          success: false,
          error: {
            code: 'USER_NOT_FOUND',
            message: 'Access denied. User not found.'
          }
        });
        return;
      }

      // Add user to request object
      req.user = user;
      req.userId = user._id.toString();
      
      next();
    } catch (error) {
      if (error instanceof jwt.JsonWebTokenError) {
        res.status(401).json({
          success: false,
          error: {
            code: 'INVALID_TOKEN',
            message: 'Access denied. Invalid token.'
          }
        });
        return;
      }

      if (error instanceof jwt.TokenExpiredError) {
        res.status(401).json({
          success: false,
          error: {
            code: 'TOKEN_EXPIRED',
            message: 'Access denied. Token expired.'
          }
        });
        return;
      }

      console.error('Authentication error:', error);
      res.status(500).json({
        success: false,
        error: {
          code: 'AUTHENTICATION_ERROR',
          message: 'Something went wrong during authentication.'
        }
      });
    }
  }

  // Optional authentication (doesn't fail if no token)
  static async optionalAuth(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const authHeader = req.header('Authorization');
      
      if (!authHeader) {
        return next();
      }

      const token = authHeader.replace('Bearer ', '');
      
      if (!token) {
        return next();
      }

      const decoded = AuthMiddleware.verifyToken(token);
      const user = await User.findById(decoded.userId).select('-password');
      
      if (user) {
        req.user = user;
        req.userId = user._id.toString();
      }
      
      next();
    } catch (error) {
      // Continue without authentication
      next();
    }
  }

  // Admin middleware (if needed later)
  static async requireAdmin(req: Request, res: Response, next: NextFunction): Promise<void> {
    // For now, just continue - can be enhanced later
    next();
  }
}

export default AuthMiddleware;