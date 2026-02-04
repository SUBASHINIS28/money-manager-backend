import WebSocket from 'ws';
import jwt from 'jsonwebtoken';
import { Server } from 'http';
import { Transaction } from '../models/Transaction';
import { Account } from '../models/Account';
import { debounce } from '../utils/performance';

// WebSocket message types
interface WSMessage {
  type: 'subscribe' | 'unsubscribe' | 'ping' | 'refresh';
  topic?: string;
  data?: any;
}

interface WSResponse {
  type: 'data' | 'error' | 'pong';
  topic?: string;
  data?: any;
  message?: string;
}

// Client subscription tracking
interface WebSocketClient extends WebSocket {
  userId?: string;
  subscriptions: Set<string>;
  isAlive: boolean;
}

class WebSocketServer {
  private wss: WebSocket.Server;
  private clients: Map<string, Set<WebSocketClient>> = new Map();
  private broadcastQueues: Map<string, any[]> = new Map();

  constructor(server: Server) {
    this.wss = new WebSocket.Server({ 
      server,
      path: '/ws'
    });

    this.setupWebSocketServer();
    this.startHeartbeat();
    this.startBroadcastProcessor();
  }

  private setupWebSocketServer(): void {
    this.wss.on('connection', (ws: WebSocketClient, request) => {
      console.log('New WebSocket connection');
      
      // Initialize client properties
      ws.subscriptions = new Set();
      ws.isAlive = true;

      // Authenticate connection
      this.authenticateClient(ws, request);

      // Handle messages
      ws.on('message', (message: string) => {
        try {
          const parsedMessage: WSMessage = JSON.parse(message);
          this.handleMessage(ws, parsedMessage);
        } catch (error) {
          console.error('Invalid WebSocket message:', error);
          this.sendError(ws, 'Invalid message format');
        }
      });

      // Handle connection close
      ws.on('close', () => {
        this.handleDisconnection(ws);
      });

      // Handle errors
      ws.on('error', (error) => {
        console.error('WebSocket error:', error);
      });

      // Ping response for heartbeat
      ws.on('pong', () => {
        ws.isAlive = true;
      });
    });
  }

  private authenticateClient(ws: WebSocketClient, request: any): void {
    try {
      const url = new URL(request.url, `http://${request.headers.host}`);
      const token = url.searchParams.get('token');

      if (!token) {
        ws.close(1008, 'Authentication token required');
        return;
      }

      const decoded = jwt.verify(token, process.env.JWT_SECRET!) as any;
      ws.userId = decoded.userId;

      // Add client to user's connection list
      if (!this.clients.has(ws.userId)) {
        this.clients.set(ws.userId, new Set());
      }
      this.clients.get(ws.userId)!.add(ws);

      console.log(`WebSocket authenticated for user: ${ws.userId}`);
    } catch (error) {
      console.error('WebSocket authentication failed:', error);
      ws.close(1008, 'Invalid authentication token');
    }
  }

  private handleMessage(ws: WebSocketClient, message: WSMessage): void {
    if (!ws.userId) {
      this.sendError(ws, 'Not authenticated');
      return;
    }

    switch (message.type) {
      case 'subscribe':
        this.handleSubscribe(ws, message.topic!);
        break;
      case 'unsubscribe':
        this.handleUnsubscribe(ws, message.topic!);
        break;
      case 'ping':
        this.sendMessage(ws, { type: 'pong' });
        break;
      case 'refresh':
        this.handleRefresh(ws, message.topic!);
        break;
      default:
        this.sendError(ws, 'Unknown message type');
    }
  }

  private handleSubscribe(ws: WebSocketClient, topic: string): void {
    if (!topic) {
      this.sendError(ws, 'Topic is required for subscription');
      return;
    }

    ws.subscriptions.add(topic);
    console.log(`User ${ws.userId} subscribed to ${topic}`);

    // Send initial data for the subscribed topic
    this.sendInitialData(ws, topic);
  }

  private handleUnsubscribe(ws: WebSocketClient, topic: string): void {
    ws.subscriptions.delete(topic);
    console.log(`User ${ws.userId} unsubscribed from ${topic}`);
  }

  private handleRefresh(ws: WebSocketClient, topic: string): void {
    if (ws.subscriptions.has(topic)) {
      this.sendInitialData(ws, topic);
    }
  }

  private async sendInitialData(ws: WebSocketClient, topic: string): Promise<void> {
    try {
      const userId = ws.userId;
      let data: any;

      switch (topic) {
        case 'transactions':
          data = await this.getRecentTransactions(userId!);
          break;
        case 'balances':
          data = await this.getUserBalances(userId!);
          break;
        case 'analytics':
          data = await this.getAnalyticsData(userId!);
          break;
        default:
          this.sendError(ws, `Unknown topic: ${topic}`);
          return;
      }

      this.sendMessage(ws, {
        type: 'data',
        topic,
        data
      });
    } catch (error) {
      console.error(`Error sending initial data for ${topic}:`, error);
      this.sendError(ws, `Failed to load ${topic} data`);
    }
  }

  private handleDisconnection(ws: WebSocketClient): void {
    if (ws.userId) {
      const userConnections = this.clients.get(ws.userId);
      if (userConnections) {
        userConnections.delete(ws);
        if (userConnections.size === 0) {
          this.clients.delete(ws.userId);
        }
      }
      console.log(`User ${ws.userId} disconnected`);
    }
  }

  private sendMessage(ws: WebSocketClient, message: WSResponse): void {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(message));
    }
  }

  private sendError(ws: WebSocketClient, message: string): void {
    this.sendMessage(ws, {
      type: 'error',
      message
    });
  }

  // Heartbeat to detect dead connections
  private startHeartbeat(): void {
    setInterval(() => {
      this.wss.clients.forEach((ws: WebSocketClient) => {
        if (!ws.isAlive) {
          return ws.terminate();
        }
        
        ws.isAlive = false;
        ws.ping();
      });
    }, 30000); // Every 30 seconds
  }

  // Broadcast processor to batch updates
  private startBroadcastProcessor(): void {
    setInterval(() => {
      this.processBroadcastQueues();
    }, 1000); // Process every 1 second
  }

  private processBroadcastQueues(): void {
    this.broadcastQueues.forEach((updates, topic) => {
      if (updates.length > 0) {
        // Get the latest update for each topic
        const latestUpdate = updates[updates.length - 1];
        this.broadcastToTopic(topic, latestUpdate);
        
        // Clear the queue
        this.broadcastQueues.set(topic, []);
      }
    });
  }

  // Public methods to broadcast updates
  public broadcastTransactionUpdate(userId: string, transactionData: any): void {
    this.queueBroadcast('transactions', userId, transactionData);
  }

  public broadcastBalanceUpdate(userId: string, balanceData: any): void {
    this.queueBroadcast('balances', userId, balanceData);
  }

  public broadcastAnalyticsUpdate(userId: string, analyticsData: any): void {
    this.queueBroadcast('analytics', userId, analyticsData);
  }

  private queueBroadcast(topic: string, userId: string, data: any): void {
    const queueKey = `${userId}:${topic}`;
    if (!this.broadcastQueues.has(queueKey)) {
      this.broadcastQueues.set(queueKey, []);
    }
    this.broadcastQueues.get(queueKey)!.push(data);
  }

  private broadcastToTopic(topicKey: string, data: any): void {
    const [userId, topic] = topicKey.split(':');
    const userConnections = this.clients.get(userId);
    
    if (userConnections) {
      userConnections.forEach(ws => {
        if (ws.subscriptions.has(topic)) {
          this.sendMessage(ws, {
            type: 'data',
            topic,
            data
          });
        }
      });
    }
  }

  // Data fetching methods
  private async getRecentTransactions(userId: string): Promise<any[]> {
    return await Transaction.find({ userId })
      .sort({ createdAt: -1 })
      .limit(50)
      .lean();
  }

  private async getUserBalances(userId: string): Promise<Record<string, number>> {
    const accounts = await Account.find({ userId }).lean();
    const balances: Record<string, number> = {};
    
    accounts.forEach(account => {
      balances[account._id.toString()] = account.balance || 0;
    });
    
    return balances;
  }

  private async getAnalyticsData(userId: string): Promise<any> {
    // Get basic analytics data
    const transactions = await Transaction.find({ userId }).lean();
    const currentMonth = new Date().getMonth();
    const currentYear = new Date().getFullYear();
    
    const thisMonthTransactions = transactions.filter(t => {
      const transactionDate = new Date(t.createdAt);
      return transactionDate.getMonth() === currentMonth && 
             transactionDate.getFullYear() === currentYear;
    });
    
    const lastMonthTransactions = transactions.filter(t => {
      const transactionDate = new Date(t.createdAt);
      const lastMonth = currentMonth === 0 ? 11 : currentMonth - 1;
      const year = currentMonth === 0 ? currentYear - 1 : currentYear;
      return transactionDate.getMonth() === lastMonth && 
             transactionDate.getFullYear() === year;
    });
    
    const thisMonthTotal = thisMonthTransactions.reduce((sum, t) => sum + t.amount, 0);
    const lastMonthTotal = lastMonthTransactions.reduce((sum, t) => sum + t.amount, 0);
    
    const monthlyGrowth = lastMonthTotal === 0 ? 0 : 
      ((thisMonthTotal - lastMonthTotal) / Math.abs(lastMonthTotal)) * 100;
    
    return {
      monthlyGrowth,
      thisMonthTransactions: thisMonthTransactions.length,
      thisMonthTotal,
      lastMonthTotal
    };
  }

  // Cleanup method
  public close(): void {
    this.wss.close();
  }
}

export default WebSocketServer;