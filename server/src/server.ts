import express from "express";
import cors from "cors";
import { createServer } from "node:http";
import { Server } from "socket.io";
import type { Participant } from "./types.ts";

const ROOMS = ["salle-1", "salle-2", "salle-3"];
const participants = new Map<string, Participant>();
const ADMIN_TOKEN = process.env.ADMIN_TOKEN ?? "";

const app = express();
app.use(cors());

const httpServer = createServer(app);
const io = new Server(httpServer, {
  cors: { origin: "*" }
});

function roomParticipants(room: string){
  const pseudos = [];

  for (const participant of participants.values()) {
    if (participant.room === room) {
      pseudos.push(participant.pseudo);
    }
  }
  return pseudos;
}

function broadcastParticipants(room: string) {
  io.to(room).emit("room:participants", roomParticipants(room))
}

const admin = io.of("/admin");
admin.use((socket, next) => {
  const token = socket.handshake.auth.token;

  if (ADMIN_TOKEN === "" || token !== ADMIN_TOKEN) {
    return next(new Error("Token invalide"));
  }
  next();
})

admin.on("connection", (socket) => {
  console.log(`Admin connecté : ${socket.id}`);

  socket.on("disconnecte", () => {
    console.log(`Admin déconnecté : ${socket.id}`);
  });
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

    const previousRoom = participant.room;
    if (previousRoom !== null) {
      socket.leave(previousRoom);
    }
    socket.join(room);
    participant.room = room;

    broadcastParticipants(room);
    if (previousRoom !== null) {
      broadcastParticipants(previousRoom);
    }

    ack({ok: true});
  })

  socket.on("disconnect", () => {
    const room = participants.get(pseudo)?.room ?? null;
    participants.delete(pseudo);
    if (room !== null) {
      broadcastParticipants(room)
    }
    console.log(`Déconnecté : ${pseudo}`);
  })
});

const PORT = process.env.PORT || 3001;
httpServer.listen(PORT, () => {
  console.log(`Serveur démarré sur http://localhost:${PORT}`)
});