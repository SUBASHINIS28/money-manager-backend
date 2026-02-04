import mongoose from 'mongoose';

/**
 * Database Performance Optimization
 * Add indexes for improved query performance
 */
// Helper function to create index with error handling
const createIndexSafely = async (collection: any, indexSpec: any, options: any = {}) => {
  try {
    await collection.createIndex(indexSpec, options);
  } catch (error: any) {
    // Ignore "index already exists" errors (code 85 or 86)
    if (error.code === 85 || error.code === 86) {
      // Index already exists, skip
      return;
    }
    throw error;
  }
};

export const createDatabaseIndexes = async () => {
  try {
    console.log('Creating database indexes for performance optimization...');

    // Transaction Collection Indexes
    const Transaction = mongoose.model('Transaction');
    await createIndexSafely(Transaction.collection, { userId: 1, createdAt: -1 });
    await createIndexSafely(Transaction.collection, { userId: 1, category: 1 });
    await createIndexSafely(Transaction.collection, { userId: 1, account: 1 });
    await createIndexSafely(Transaction.collection, { userId: 1, division: 1, createdAt: -1 });
    await createIndexSafely(Transaction.collection, { userId: 1, amount: -1 });
    await createIndexSafely(Transaction.collection, { description: 'text' });

    // Account Collection Indexes
    const Account = mongoose.model('Account');
    await createIndexSafely(Account.collection, { userId: 1 });
    await createIndexSafely(Account.collection, { userId: 1, type: 1 });
    await createIndexSafely(Account.collection, { userId: 1, division: 1 });
    await createIndexSafely(Account.collection, { userId: 1, balance: -1 });

    // Transfer Collection Indexes
    const Transfer = mongoose.model('Transfer');
    await createIndexSafely(Transfer.collection, { userId: 1, createdAt: -1 });
    await createIndexSafely(Transfer.collection, { userId: 1, fromAccount: 1 });
    await createIndexSafely(Transfer.collection, { userId: 1, toAccount: 1 });
    await createIndexSafely(Transfer.collection, { userId: 1, status: 1 });

    // Category Collection Indexes
    const Category = mongoose.model('Category');
    await createIndexSafely(Category.collection, { userId: 1 });
    await createIndexSafely(Category.collection, { userId: 1, division: 1, type: 1 });
    await createIndexSafely(Category.collection, { userId: 1, isActive: 1 });
    // Skip userId + name index as it already exists as unique in schema
    // await createIndexSafely(Category.collection, { userId: 1, name: 1 });

    // User Collection Indexes
    const User = mongoose.model('User');
    // Email unique index (likely already exists from schema)
    await createIndexSafely(User.collection, { email: 1 });
    // Phone index
    await createIndexSafely(User.collection, { phone: 1 });

    console.log('✅ Database indexes created successfully');
  } catch (error) {
    console.error('❌ Error creating database indexes:', error);
    throw error;
  }
};

/**
 * Query Performance Monitoring
 */
export const enableQueryLogging = () => {
  if (process.env.NODE_ENV === 'development') {
    mongoose.set('debug', (collectionName: string, method: string, query: any, doc: any) => {
      console.log(`🔍 MongoDB Query: ${collectionName}.${method}`, JSON.stringify(query));
    });
  }
};

/**
 * Database Connection Optimization
 */
export const optimizeDatabaseConnection = () => {
  // Connection pool optimization
  mongoose.connection.on('connected', () => {
    console.log('✅ MongoDB connection established with optimizations');
  });

  mongoose.connection.on('error', (err) => {
    console.error('❌ MongoDB connection error:', err);
  });

  mongoose.connection.on('disconnected', () => {
    console.log('⚠️ MongoDB disconnected');
  });

  // Graceful shutdown
  process.on('SIGINT', async () => {
    await mongoose.connection.close();
    console.log('🔐 MongoDB connection closed through app termination');
    process.exit(0);
  });
};