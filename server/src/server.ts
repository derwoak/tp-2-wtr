import express from "express";
import cors from "cors";
import { createServer } from "node:http";
import { Server } from "socket.io";

const app = express();
app.use(cors());

const httpServer = createServer(app);
const io = new Server(
  httpServer, {
    cors: {
      origin: "*"
    }
  });

io.on("connection", (socket) => {
  console.log("Connecté :", socket.id);
});

const PORT = process.env.PORT || 3001;
httpServer.listen(PORT, () => {
  console.log(`Serveur démarré sur http://localhost:${PORT}`)
});