# Money Manager Backend

## 🚀 Node.js Backend API for Money Manager Application

### Tech Stack

- **Runtime**: Node.js with TypeScript
- **Framework**: Express.js
- **Database**: MongoDB Atlas
- **Package Manager**: pnpm

### Quick Start

1. **Install Dependencies**

   ```bash
   pnpm install
   ```

2. **Environment Setup**
   - Update `.env` file with your MongoDB password
   - Replace `<db_password>` with your actual MongoDB Atlas password

3. **Start Development Server**

   ```bash
   pnpm run dev
   ```

4. **Build for Production**
   ```bash
   pnpm run build
   pnpm start
   ```

### API Endpoints

- **Health Check**: `GET /api/health`
- **API Info**: `GET /api`

### Environment Variables

```env
NODE_ENV=development
PORT=3001
MONGODB_URI=mongodb+srv://nandakishore24:<db_password>@moneymanager.oh51kvd.mongodb.net/moneymanager
JWT_SECRET=your-super-secret-jwt-key
CORS_ORIGIN=http://localhost:3000
```

### Project Structure

```
src/
├── controllers/    # Request handlers
├── models/        # Database models
├── routes/        # Express routes
├── middleware/    # Custom middleware
├── services/      # Business logic
├── utils/         # Utility functions
├── types/         # TypeScript types
├── config/        # Configuration files
└── server.ts      # Main server file
```
