import { Request, Response, NextFunction } from 'express';
import { ValidationError } from 'express-validator';

// Custom error types
export class AppError extends Error {
  public statusCode: number;
  public isOperational: boolean;
  public errorCode?: string;

  constructor(message: string, statusCode: number, errorCode?: string) {
    super(message);
    this.statusCode = statusCode;
    this.isOperational = true;
    this.errorCode = errorCode;

    Error.captureStackTrace(this, this.constructor);
  }
}

export class ValidationAppError extends AppError {
  public validationErrors: any[];

  constructor(message: string, validationErrors: any[]) {
    super(message, 400, 'VALIDATION_ERROR');
    this.validationErrors = validationErrors;
  }
}

// Error logger utility
const logError = (error: Error, req: Request) => {
  const logData = {
    timestamp: new Date().toISOString(),
    method: req.method,
    url: req.originalUrl,
    userAgent: req.get('User-Agent'),
    userId: (req as any).user?.userId,
    ip: req.ip,
    error: {
      name: error.name,
      message: error.message,
      stack: error.stack,
    },
  };

  if (process.env.NODE_ENV === 'production') {
    // In production, log to external service (e.g., Winston, Loggly, etc.)
    console.error('🚨 Application Error:', JSON.stringify(logData));
  } else {
    // In development, log with more details
    console.error('🚨 Application Error:');
    console.error('Method:', req.method);
    console.error('URL:', req.originalUrl);
    console.error('User ID:', (req as any).user?.userId);
    console.error('Error:', error.message);
    console.error('Stack:', error.stack);
  }
};

// Send error response
const sendErrorResponse = (err: AppError, res: Response) => {
  const response: any = {
    success: false,
    message: err.message,
    timestamp: new Date().toISOString(),
  };

  // Add error code if available
  if (err.errorCode) {
    response.errorCode = err.errorCode;
  }

  // Add validation errors if it's a validation error
  if (err instanceof ValidationAppError && err.validationErrors) {
    response.validationErrors = err.validationErrors;
  }

  // Don't leak error details in production
  if (process.env.NODE_ENV === 'development') {
    response.stack = err.stack;
  }

  res.status(err.statusCode).json(response);
};

// Handle specific error types
const handleCastErrorDB = (err: any) => {
  const message = `Invalid ${err.path}: ${err.value}`;
  return new AppError(message, 400, 'INVALID_ID');
};

const handleDuplicateFieldsDB = (err: any) => {
  const field = Object.keys(err.keyValue)[0];
  const value = err.keyValue[field];
  const message = `${field.charAt(0).toUpperCase() + field.slice(1)} '${value}' already exists`;
  return new AppError(message, 400, 'DUPLICATE_FIELD');
};

const handleValidationErrorDB = (err: any) => {
  const errors = Object.values(err.errors).map((el: any) => el.message);
  const message = `Invalid input data: ${errors.join('. ')}`;
  return new AppError(message, 400, 'VALIDATION_ERROR');
};

const handleJWTError = () =>
  new AppError('Invalid token. Please log in again', 401, 'INVALID_TOKEN');

const handleJWTExpiredError = () =>
  new AppError('Your token has expired. Please log in again', 401, 'EXPIRED_TOKEN');

/**
 * Global error handling middleware
 */
export const globalErrorHandler = (
  err: any,
  req: Request,
  res: Response,
  next: NextFunction
) => {
  let error = { ...err };
  error.message = err.message;

  // Log error
  logError(err, req);

  // Handle specific error types
  if (err.name === 'CastError') error = handleCastErrorDB(error);
  if (err.code === 11000) error = handleDuplicateFieldsDB(error);
  if (err.name === 'ValidationError') error = handleValidationErrorDB(error);
  if (err.name === 'JsonWebTokenError') error = handleJWTError();
  if (err.name === 'TokenExpiredError') error = handleJWTExpiredError();

  // Ensure error has status code
  if (!error.statusCode) {
    error.statusCode = 500;
    error.message = 'Internal server error';
  }

  sendErrorResponse(error, res);
};

/**
 * Catch async errors wrapper
 */
export const catchAsync = (fn: Function) => {
  return (req: Request, res: Response, next: NextFunction) => {
    fn(req, res, next).catch(next);
  };
};

/**
 * Handle unhandled routes
 */
export const handleNotFound = (req: Request, res: Response, next: NextFunction) => {
  const err = new AppError(`Route ${req.originalUrl} not found`, 404, 'ROUTE_NOT_FOUND');
  next(err);
};

/**
 * Request timeout middleware
 */
export const requestTimeout = (timeoutMs: number = 30000) => {
  return (req: Request, res: Response, next: NextFunction) => {
    const timeout = setTimeout(() => {
      if (!res.headersSent) {
        res.status(408).json({
          success: false,
          message: 'Request timeout',
          errorCode: 'REQUEST_TIMEOUT',
        });
      }
    }, timeoutMs);

    // Clear timeout when response finishes
    res.on('finish', () => {
      clearTimeout(timeout);
    });

    next();
  };
};

/**
 * Request rate limiting helpers
 */
export const createRateLimit = () => {
  const requests = new Map();

  return (maxRequests: number, windowMs: number) => {
    return (req: Request, res: Response, next: NextFunction) => {
      const key = req.ip + (req.user ? (req as any).user.userId : '');
      const now = Date.now();
      
      if (!requests.has(key)) {
        requests.set(key, { count: 1, resetTime: now + windowMs });
        return next();
      }

      const userData = requests.get(key);
      
      if (now > userData.resetTime) {
        requests.set(key, { count: 1, resetTime: now + windowMs });
        return next();
      }

      if (userData.count >= maxRequests) {
        return res.status(429).json({
          success: false,
          message: 'Too many requests',
          errorCode: 'RATE_LIMIT_EXCEEDED',
          retryAfter: Math.ceil((userData.resetTime - now) / 1000),
        });
      }

      userData.count++;
      next();
    };
  };
};