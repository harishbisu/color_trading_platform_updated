import React, { createContext, useContext, useEffect, useState } from 'react';
import { io, Socket } from 'socket.io-client';

interface GameState {
  gameId: number;
  status: 'pending' | 'betting' | 'closed' | 'finalized';
  bettingStartTime: Date;
  bettingEndTime: Date;
  winningColor?: string;
  payoutMultiplier?: string;
  totalBets?: string;
  totalWinnings?: string;
  houseEdgeAmount?: string;
}

interface SocketContextType {
  socket: Socket | null;
  gameState: GameState | null;
  isConnected: boolean;
  bettingEnded: boolean;
  gameFinalized: boolean;
}

const SocketContext = createContext<SocketContextType>({
  socket: null,
  gameState: null,
  isConnected: false,
  bettingEnded: false,
  gameFinalized: false,
});

export const useSocket = () => {
  const context = useContext(SocketContext);
  if (!context) {
    throw new Error('useSocket must be used within SocketProvider');
  }
  return context;
};

export const SocketProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [socket, setSocket] = useState<Socket | null>(null);
  const [gameState, setGameState] = useState<GameState | null>(null);
  const [isConnected, setIsConnected] = useState(false);
  const [bettingEnded, setBettingEnded] = useState(false);
  const [gameFinalized, setGameFinalized] = useState(false);

  useEffect(() => {
    const newSocket = io(window.location.origin, {
      path: '/socket.io',
      reconnection: true,
      reconnectionDelay: 1000,
      reconnectionDelayMax: 5000,
      reconnectionAttempts: 5,
    });

    newSocket.on('connect', () => {
      setIsConnected(true);
      console.log('[Socket] Connected');
    });

    newSocket.on('disconnect', () => {
      setIsConnected(false);
      console.log('[Socket] Disconnected');
    });

    newSocket.on('gameInitialized', (state: GameState) => {
      setGameState(state);
      setBettingEnded(false);
      setGameFinalized(false);
      console.log('[Socket] Game initialized:', state);
    });

    newSocket.on('bettingStarted', (data: { gameId: number; bettingEndTime: string }) => {
      setGameState((prev) => prev ? { ...prev, status: 'betting' } : null);
      console.log('[Socket] Betting started');
    });

    newSocket.on('bettingEnded', (data: { gameId: number }) => {
      setBettingEnded(true);
      setGameState((prev) => prev ? { ...prev, status: 'closed' } : null);
      console.log('[Socket] Betting ended');
    });

    newSocket.on('betPlaced', (data: any) => {
      console.log('[Socket] Bet placed:', data);
    });

    newSocket.on('gameFinalized', (state: GameState) => {
      setGameFinalized(true);
      setGameState(state);
      console.log('[Socket] Game finalized:', state);
    });

    newSocket.on('error', (error: any) => {
      console.error('[Socket] Error:', error);
    });

    setSocket(newSocket);

    return () => {
      newSocket.disconnect();
    };
  }, []);

  return (
    <SocketContext.Provider value={{ socket, gameState, isConnected, bettingEnded, gameFinalized }}>
      {children}
    </SocketContext.Provider>
  );
};
