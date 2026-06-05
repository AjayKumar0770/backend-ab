import express from 'express';
import { createServer } from 'http';
import { Server } from 'socket.io';
import cors from 'cors';
import dotenv from 'dotenv';

// Load environment variables
dotenv.config();

const app = express();
const port = process.env.PORT || 3001;

// Parse allowed origins and strip trailing slashes
const allowedOrigins = [
  process.env.FRONTEND_A_URL,
  process.env.FRONTEND_B_URL,
  'http://localhost:5173',
  'http://localhost:5174',
  'http://127.0.0.1:5173',
  'http://127.0.0.1:5174'
]
  .filter((origin): origin is string => typeof origin === 'string' && origin.length > 0)
  .map(origin => origin.replace(/\/$/, ''));

console.log('Allowed Origins:', allowedOrigins);

// Express CORS setup
app.use(cors({
  origin: (origin, callback) => {
    // Allow requests with no origin (like mobile apps, curl, or server-to-server)
    if (!origin) {
      return callback(null, true);
    }
    const normalizedOrigin = origin.replace(/\/$/, '');
    if (allowedOrigins.includes(normalizedOrigin)) {
      return callback(null, true);
    }
    console.warn(`Origin blocked by CORS: ${origin}`);
    return callback(new Error('Not allowed by CORS'));
  },
  credentials: true
}));

app.use(express.json());

// REST HTTP Health Check Endpoint
app.get('/health', (req, res) => {
  res.json({
    status: 'ok',
    timestamp: new Date().toISOString(),
    uptime: process.uptime()
  });
});

// Create HTTP server
const server = createServer(app);

// Initialize Socket.io with dynamic CORS
const io = new Server(server, {
  cors: {
    origin: (origin, callback) => {
      if (!origin) {
        return callback(null, true);
      }
      const normalizedOrigin = origin.replace(/\/$/, '');
      if (allowedOrigins.includes(normalizedOrigin)) {
        return callback(null, true);
      }
      return callback(null, false);
    },
    methods: ['GET', 'POST'],
    credentials: true
  }
});

interface MessagePayload {
  text: string;
  sender: 'A' | 'B';
  timestamp: string;
}

// Socket.io connection logic
io.on('connection', (socket) => {
  const origin = socket.handshake.headers.origin || 'Unknown Origin';
  console.log(`[Socket Connected] ID: ${socket.id} from ${origin}`);

  // Listen for 'send_message' events from clients
  socket.on('send_message', (payload: MessagePayload) => {
    console.log(`[Message Received] From Client ${payload.sender}: "${payload.text}" [${payload.timestamp}]`);
    
    // Broadcast message to all connected clients (both Frontend A and Frontend B)
    io.emit('receive_message', payload);
    console.log(`[Message Broadcasted] Sent to all clients`);
  });

  // Handle client disconnect
  socket.on('disconnect', (reason) => {
    console.log(`[Socket Disconnected] ID: ${socket.id}. Reason: ${reason}`);
  });
});

// Start the server
server.listen(port, () => {
  console.log(`==================================================`);
  console.log(` Central Real-Time Backend API is running!`);
  console.log(` Port: ${port}`);
  console.log(` Health Check: http://localhost:${port}/health`);
  console.log(`==================================================`);
});
