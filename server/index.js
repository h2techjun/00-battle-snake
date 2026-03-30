const { Server } = require('colyseus');
const { createServer } = require('http');
const express = require('express');
const cors = require('cors');
const { GameRoom } = require('./rooms/GameRoom');

const app = express();
app.use(cors());
app.use(express.json());

// Health check
app.get('/health', (req, res) => {
  res.json({ status: 'ok', rooms: gameServer.matchMaker.stats });
});

// List public rooms
app.get('/rooms', async (req, res) => {
  try {
    const rooms = await gameServer.matchMaker.query({ name: 'game' });
    const publicRooms = rooms
      .filter(r => r.metadata?.isPublic)
      .map(r => ({
        roomId: r.roomId,
        name: r.metadata?.roomName || 'Battle Room',
        players: r.clients,
        maxPlayers: r.maxClients,
        gamePhase: r.metadata?.gamePhase || 'waiting',
        createdAt: r.createdAt,
      }));
    res.json(publicRooms);
  } catch (e) {
    res.json([]);
  }
});

const httpServer = createServer(app);

const gameServer = new Server({
  server: httpServer,
});

// Register game room
gameServer.define('game', GameRoom)
  .filterBy(['roomCode']); // Allow filtering by room code for private rooms

const PORT = process.env.PORT || 2567;

gameServer.listen(PORT).then(() => {
  console.log(`[Battle Snake Server] Listening on port ${PORT}`);
  console.log(`[Battle Snake Server] Colyseus Monitor: http://localhost:${PORT}/colyseus`);
});
