import express from "express";
import cors from "cors";
import { createServer } from "node:http";
import { Server } from "socket.io";
import type { Participant } from "./types.ts";

const ROOMS = ["salle-1", "salle-2", "salle-3"];
const participants = new Map<string, Participant>();

const app = express();
app.use(cors());

const httpServer = createServer(app);
const io = new Server(httpServer, {
  cors: { origin: "*" }
});

io.use((socket, next) => {
  const handshake = socket.handshake.auth.pseudo;
  const pseudo = handshake.trim();

  if (pseudo === "") {
    return next(new Error("Pseudo requis"));
  }
  if (participants.has(pseudo)) {
    return next(new Error("Pseudo déjà pris"));
  }

  socket.data.pseudo = pseudo;
  next();
})

io.on("connection", (socket) => {
  const pseudo = socket.data.pseudo;
  participants.set(pseudo, { pseudo, room: null });
  console.log(`Connecté : ${pseudo}`);

  socket.on("room:join", (room, ack) => {
    if (!ROOMS.includes(room)) {
      return ack({
        ok: false,
        reason: "Salle inconnue"
      });
    }

    const participant = participants.get(pseudo);
    if (!participant) {
      return ack({
        ok: false,
        reason: "Participant inconnu"
      });
    }

    if (participant.room === room) {
      return ack({
        ok: true
      })
    }

    if (participant.room !== null) {
      socket.leave(participant.room);
    }
    socket.join(room);
    participant.room = room;
    ack({ok: true});
  })


  socket.on("disconnect", () => {
    participants.delete(pseudo);
    console.log(`Déconnecté : ${pseudo}`);
  })
});

const PORT = process.env.PORT || 3001;
httpServer.listen(PORT, () => {
  console.log(`Serveur démarré sur http://localhost:${PORT}`)
});