import express from "express";
import cors from "cors";
import { createServer } from "node:http";
import { Server } from "socket.io";
import type { Participant, Poll, Vote } from "./types.ts";

const ROOMS = ["salle-1", "salle-2", "salle-3"];
const participants = new Map<string, Participant>();
const polls: Poll[] = [];
const votes: Vote[] = [];
let nextPollId = 1;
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

function roomWithPoolAlreadyOpen(room: string) {
  return polls.find((poll) => poll.room === room && poll.open);
}

function pollResults(pollId: number) {
  const poll = polls.find((p) => p.id === pollId);
  const results: Record<string, number> = {};
  if (!poll) return results;

  for (const choice of poll.choices) {
    results[choice] = 0;
  }
  for (const vote of votes) {
    if (vote.pollId === pollId) {
      results[vote.choice] = (results[vote.choice] ?? 0) + 1;
    }
  }
  return results;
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

  socket.on("pool:open", (data, ack) => {
    const room = data.room;
    const question = data.question;
    const choices: string[] = [];
    for (const c of data.choices) {
      choices.push(String(c).trim());
    }

    if (!ROOMS.includes(room)) {
      return ack({
        ok: false,
        reason: "Salle inconnue"
      });
    }
    if (question === "") {
      return ack({
        ok: false,
        reason: "Question vide"
      });
    }
    if (choices.length < 2 || choices.length > 4) {
      return ack({
        ok: false,
        reason: "Entre 2 et 4 choix"
      });
    }
    if (roomWithPoolAlreadyOpen(room) !== undefined) {
      return ack({
        ok: false,
        reason: "Un sondage est déjà ouvert dans cette salle"
      });
    }

    const poll = {
      id: nextPollId++,
      room,
      question,
      choices,
      open: true
    };
    polls.push(poll);
    ack({
      ok: true,
      poll
    });
    io.to(room).emit("poll:opened", {
      poll,
      results: pollResults(poll.id) });
  })

  socket.on("disconnect", () => {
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