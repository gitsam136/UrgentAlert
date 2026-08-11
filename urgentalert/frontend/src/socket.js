import { io } from 'socket.io-client';

// In dev, Vite proxies /api to the backend, but socket.io needs the raw backend URL.
export const socket = io('http://localhost:4000', { autoConnect: true });
