import express from 'express';
import { createServer } from 'http';
import mongoose from 'mongoose';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import rateLimit from 'express-rate-limit';
import dotenv from 'dotenv';
import { defaultCategories, Category } from './models';
import apiRoutes from './routes';
import WebSocketServer from './services/websocketService';
import { setWebSocketServer } from './services/realTimeService';

// Phase 9 Optimizations
import { createDatabaseIndexes, enableQueryLogging, optimizeDatabaseConnection } from './utils/databaseOptimization';
import { cacheMiddleware, cacheConfigs, invalidateCache } from './middleware/cacheMiddleware';
import { globalErrorHandler, handleNotFound, requestTimeout, AppError } from './middleware/errorHandling';

// Load environment variables
dotenv.config();

// Create Express app and HTTP server
const app: express.Application = express();
const server = createServer(app);
const PORT = process.env.PORT || 3001;

// Initialize WebSocket server
let wsServer: WebSocketServer;

// Rate limiting
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: parseInt(process.env.API_RATE_LIMIT || '100'), // limit each IP to 100 requests per windowMs
  message: {
    error: 'Too many requests from this IP, please try again later.'
  }
});

// Middleware
app.use(helmet()); // Security headers
app.use(morgan('combined')); // Logging
app.use(limiter); // Rate limiting
app.use(cors({
  origin: process.env.CORS_ORIGIN || 'http://localhost:5173',
  credentials: true
}));
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// Phase 9 Optimizations
app.use(requestTimeout(30000)); // 30 second timeout

// Enable query logging in development
if (process.env.NODE_ENV === 'development') {
  enableQueryLogging();
}

// Cache middleware for analytics endpoints
app.use('/api/analytics', cacheMiddleware(cacheConfigs.analytics));
app.use('/api/categories/breakdown', cacheMiddleware(cacheConfigs.analytics));
app.use('/api/categories/trends', cacheMiddleware(cacheConfigs.analytics));
app.use('/api/categories/division-comparison', cacheMiddleware(cacheConfigs.analytics));

// Routes
app.use('/api', apiRoutes);

// Global error handling (must be after routes)
app.use(handleNotFound); // 404 handler
app.use(globalErrorHandler); // Global error handler

// Seed default categories
const seedDefaultCategories = async () => {
  try {
    const count = await Category.countDocuments();
    if (count === 0) {
      console.log('📋 Seeding default categories...');
      await Category.insertMany(defaultCategories);
      console.log('✅ Default categories seeded successfully!');
    }
  } catch (error) {
    console.error('❌ Error seeding categories:', error);
  }
};

// Mount API routes
app.use('/api', apiRoutes);

// 404 handler for all unmatched routes
const connectToDatabase = async () => {
  // Get connection string outside try block so it's accessible in catch
  let mongoURI = process.env.MONGODB_URI;
  
  try {
    if (!mongoURI) {
      throw new Error('MONGODB_URI is not defined in environment variables');
    }
    
    // Trim any whitespace that might cause issues
    mongoURI = mongoURI.trim();
    
    // Validate connection string format
    if (!mongoURI.startsWith('mongodb://') && !mongoURI.startsWith('mongodb+srv://')) {
      throw new Error('Invalid MongoDB connection string format. Must start with mongodb:// or mongodb+srv://');
    }
    
    // Extract username from connection string for debugging
    const usernameMatch = mongoURI.match(/mongodb\+srv:\/\/([^:]+):/);
    const username = usernameMatch ? usernameMatch[1] : 'unknown';
    
    console.log('📡 Connecting to MongoDB...');
    console.log('👤 Username:', username);
    console.log('🔗 URI:', mongoURI.replace(/:[^:@]*@/, ':****@')); // Hide password in logs
    
    // Check if connection string has database name
    if (!mongoURI.includes('/') || mongoURI.split('/').length < 2) {
      console.warn('⚠️  Warning: Database name might be missing from connection string');
    }
    
    // Disable mongoose buffering globally
    mongoose.set('bufferCommands', false);
    mongoose.set('strictQuery', false);
    
    // Enhanced connection options for better stability and IP whitelist handling
    const connectionOptions: mongoose.ConnectOptions = {
      maxPoolSize: 10, // Maintain up to 10 socket connections
      serverSelectionTimeoutMS: 30000, // Increase to 30 seconds for better retry
      socketTimeoutMS: 45000, // Close sockets after 45 seconds of inactivity
      connectTimeoutMS: 30000, // 30 seconds to establish connection
      retryWrites: true,
      retryReads: true,
    };
    
    await mongoose.connect(mongoURI, connectionOptions);
    
    console.log('✅ MongoDB Connected successfully!');
    console.log('📊 Database:', mongoose.connection.db?.databaseName || 'Unknown');
    console.log('🏠 Host:', mongoose.connection.host);
    console.log('🔌 Port:', mongoose.connection.port);
    console.log('🔗 Connection State:', mongoose.connection.readyState === 1 ? 'Connected' : 'Disconnected');
    
    // Phase 9: Database Optimizations
    console.log('🔧 Setting up database optimizations...');
    await createDatabaseIndexes();
    optimizeDatabaseConnection();
    
    if (process.env.NODE_ENV === 'development') {
      enableQueryLogging();
    }
    
    console.log('✅ Database optimizations applied!');
    
    // Seed default categories
    await seedDefaultCategories();
    
    // Connection event listeners
    mongoose.connection.on('error', (err) => {
      console.error('❌ MongoDB connection error:', err);
    });
    
    mongoose.connection.on('disconnected', () => {
      console.log('🔌 MongoDB disconnected');
    });
    
    mongoose.connection.on('reconnected', () => {
      console.log('🔄 MongoDB reconnected');
    });
    
    // Graceful shutdown
    process.on('SIGINT', async () => {
      await mongoose.connection.close();
      console.log('🛑 MongoDB connection closed through app termination');
      process.exit(0);
    });
    
  } catch (error: any) {
    console.error('\n❌ MongoDB connection error:', error.message);
    console.error('📋 Full error details:', error);
    
    // Enhanced error detection
    if (error.code === 18 || (error.code === 8000 && error.message.includes('auth'))) {
      console.error('🔑 AUTHENTICATION FAILED - Username or password is incorrect!');
      
      // Get connection string if not available (fallback)
      const connectionString = mongoURI || process.env.MONGODB_URI || '';
      
      // Extract username from connection string for better error message
      const uriMatch = connectionString.match(/mongodb\+srv:\/\/([^:]+):/);
      const detectedUsername = uriMatch ? uriMatch[1] : 'unknown';
      
      console.error('\n🔍 Debugging Info:');
      console.error('   Detected Username:', detectedUsername);
      console.error('   Connection String Format:', connectionString.includes('mongodb+srv://') ? '✅ Correct' : '❌ Incorrect');
      
      console.error('\n📝 Step-by-Step Fix:');
      console.error('   1. Go to MongoDB Atlas: https://cloud.mongodb.com');
      console.error('   2. Click "Connect" on your cluster');
      console.error('   3. Select "Connect your application"');
      console.error('   4. Copy the ENTIRE connection string provided');
      console.error('   5. Replace MONGODB_URI in .env file with the copied string');
      console.error('   6. Make sure to replace <password> with your actual password');
      console.error('\n   OR reset the password:');
      console.error('   1. Go to: Database Access (Security → Database Access)');
      console.error('   2. Find user:', detectedUsername);
      console.error('   3. Click "Edit" → "Edit Password"');
      console.error('   4. Set a simple password (no special characters recommended)');
      console.error('   5. Copy the new password');
      console.error('   6. Update .env file: MONGODB_URI=mongodb+srv://USERNAME:NEW_PASSWORD@...');
      
      console.error('\n⚠️  IMPORTANT: If password has special characters, URL encode them!');
      console.error('   Use this format: mongodb+srv://USERNAME:ENCODED_PASSWORD@cluster.net/db');
      console.error('   Special characters that need encoding:');
      console.error('      @ → %40    # → %23    $ → %24    & → %26');
      console.error('      / → %2F    : → %3A    ? → %3F    = → %3D');
      
      console.error('\n💡 Quick Test:');
      console.error('   Try using the connection string directly from MongoDB Atlas "Connect" button');
      console.error('   It should look like: mongodb+srv://user:pass@cluster.mongodb.net/?appName=...');
      console.error('   Then add /moneymanager before the ? if database name is missing');
      
      console.error('\n🔗 MongoDB Atlas Links:');
      console.error('   Database Access: https://cloud.mongodb.com/v2#/security/database/users');
      console.error('   Network Access: https://cloud.mongodb.com/v2#/security/network/list');
    } else if (error.code === 8000) {
      console.error('🌐 Network error - check your connection');
    } else if (error.message.includes('ENOTFOUND') || error.message.includes('querySrv')) {
      console.error('🔍 DNS lookup failed - check cluster URL');
    } else if (error.message.includes('whitelist') || error.message.includes('IP') || error.message.includes('network access')) {
      console.error('🚫 IP ADDRESS NOT WHITELISTED - This is likely the issue!');
      console.error('\n📝 To fix this:');
      console.error('   1. Go to MongoDB Atlas Dashboard');
      console.error('   2. Navigate to: Network Access (or IP Access List)');
      console.error('   3. Click "Add IP Address"');
      console.error('   4. Click "Allow Access from Anywhere" (0.0.0.0/0) for development');
      console.error('      OR add your current IP address');
      console.error('   5. Wait 1-2 minutes for changes to propagate');
      console.error('   6. Try connecting again');
    } else if (error.message.includes('ReplicaSetNoPrimary') || error.message.includes('Could not connect')) {
      console.error('🚫 CONNECTION BLOCKED - Most likely IP whitelist issue');
      console.error('\n📝 Quick Fix Steps:');
      console.error('   1. MongoDB Atlas → Network Access → Add IP Address');
      console.error('   2. Select "Allow Access from Anywhere" (0.0.0.0/0)');
      console.error('   3. Confirm and wait 1-2 minutes');
      console.error('   4. Restart your server');
    }
    
    console.error('\n💡 Please check:');
    console.error('   1. MONGODB_URI in .env file is correct');
    console.error('   2. Username and password are correct');
    console.error('   3. ⚠️  IP address is whitelisted in MongoDB Atlas (MOST COMMON ISSUE)');
    console.error('   4. Cluster is running and accessible');
    console.error('   5. No firewall blocking port 27017');
    console.error('\n🔗 MongoDB Atlas Network Access: https://cloud.mongodb.com/v2#/security/network/list');
    
    process.exit(1);
  }
};

// Error handling middleware
app.use((err: Error, req: express.Request, res: express.Response, next: express.NextFunction) => {
  console.error('💥 Error:', err.message);
  res.status(500).json({
    success: false,
    error: {
      code: 'INTERNAL_SERVER_ERROR',
      message: process.env.NODE_ENV === 'development' ? err.message : 'Something went wrong!'
    }
  });
});

// 404 handler for all unmatched routes
app.use((req, res) => {
  res.status(404).json({
    success: false,
    error: {
      code: 'ROUTE_NOT_FOUND',
      message: `Route ${req.originalUrl} not found`
    }
  });
});

// Start server
const startServer = async () => {
  try {
    // Connect to database first
    await connectToDatabase();
    
    // Initialize WebSocket server
    wsServer = new WebSocketServer(server);
    setWebSocketServer(wsServer); // Make it globally available
    console.log('🌐 WebSocket server initialized!');
    
    // Start the HTTP server
    server.listen(PORT, () => {
      console.log('🚀 Server started successfully!');
      console.log(`🌐 HTTP Server running on http://localhost:${PORT}`);
      console.log(`🔌 WebSocket Server available at ws://localhost:${PORT}/ws`);
      console.log(`🩺 Health check: http://localhost:${PORT}/api/health`);
      console.log(`📖 API info: http://localhost:${PORT}/api`);
      console.log(`🌍 Environment: ${process.env.NODE_ENV || 'development'}`);
      console.log(`⚡ Real-time features: Enabled`);
      console.log(`💾 Caching: Enabled`);
      console.log(`🔧 Database optimization: Enabled`);
      console.log('⏰ Server started at:', new Date().toLocaleString());
      console.log('\n💡 Ready to accept requests!\n');
    });
    
    // Graceful shutdown handler
    const gracefulShutdown = () => {
      console.log('\n🛑 Received shutdown signal. Starting graceful shutdown...');
      
      server.close(() => {
        console.log('🔌 HTTP server closed');
        
        if (wsServer) {
          wsServer.close();
          console.log('🌐 WebSocket server closed');
        }
        
        mongoose.connection.close().then(() => {
          console.log('🗄️ MongoDB connection closed');
          console.log('✅ Graceful shutdown completed');
          process.exit(0);
        });
      });
      
      // Force shutdown after 10 seconds
      setTimeout(() => {
        console.error('⏰ Could not close connections in time, forcefully shutting down');
        process.exit(1);
      }, 10000);
    };
    
    // Listen for shutdown signals
    process.on('SIGTERM', gracefulShutdown);
    process.on('SIGINT', gracefulShutdown);
    
  } catch (error) {
    console.error('❌ Failed to start server:', error);
    process.exit(1);
  }
};

// Start the application
startServer();

// Export app for testing
export default app;