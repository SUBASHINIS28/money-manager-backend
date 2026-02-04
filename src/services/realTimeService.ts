import WebSocketServer from './websocketService';

// Shared WebSocket server instance
let wsServerInstance: WebSocketServer | null = null;

export const setWebSocketServer = (server: WebSocketServer): void => {
  wsServerInstance = server;
};

export const getWebSocketServer = (): WebSocketServer | null => {
  return wsServerInstance;
};

// Real-time update broadcasts
export const broadcastTransactionUpdate = (userId: string, data: any): void => {
  if (wsServerInstance) {
    wsServerInstance.broadcastTransactionUpdate(userId, data);
  }
};

export const broadcastBalanceUpdate = (userId: string, data: any): void => {
  if (wsServerInstance) {
    wsServerInstance.broadcastBalanceUpdate(userId, data);
  }
};

export const broadcastAnalyticsUpdate = (userId: string, data: any): void => {
  if (wsServerInstance) {
    wsServerInstance.broadcastAnalyticsUpdate(userId, data);
  }
};

export default {
  setWebSocketServer,
  getWebSocketServer,
  broadcastTransactionUpdate,
  broadcastBalanceUpdate,
  broadcastAnalyticsUpdate
};