import { Server } from "socket.io";
import { createServer } from "node:http";
import { randomUUID } from "node:crypto";

import app from "./app.ts";

import { prisma } from "./prisma.ts";

import { verifyToken } from "./utils/jwt.ts";
import type {
    ChatMessage,
    ClientToServerEvents,
    ServerToClientEvents,
    SocketData,
} from "./types/chat.ts";

const httpServer = createServer(app);

const io = new Server<
    ClientToServerEvents,
    ServerToClientEvents,
    Record<string, never>,
    SocketData
>(httpServer, {
    cors: {
        origin: "http://localhost:3001"
    }
})

io.use(async(socket, next)=> {
    const token = socket.handshake.auth.token;
    if(typeof token !== 'string' || !token) {
        return next(new Error("Missing token"));
    }

    const {data, error} = verifyToken(token);
    if(error || !data || data.type !== "access") {
        return next(new Error("Invalid access token"));
    }

    const userId = Number(data.sub);
    if (!Number.isSafeInteger(userId) || userId <= 0) {
        return next(new Error("Invalid user ID"));
    }

    try {
        const user = await prisma.user.findUnique({
            where: {
                id: userId
            },
            select: {
                id: true,
                username: true,
            }
        });
        if(!user) {
            return next(new Error("User not found"));
        }
        socket.data.user = user;
        next();
    }
    catch {
        next(new Error("Authentication failed"));
    }
})

io.on("connection", socket => {
    console.log(`Client connected: ${socket.id}`);

    socket.on("chat:send", data => {
        const {user} = socket.data;
        const message: ChatMessage = {
            id: randomUUID(),
            authorId: user.id,
            author: user.username,
            text: data.text,
            timestamp: Date.now()
        };

        io.emit("chat:message", message);
    })

    socket.on("disconnect", ()=> {
        console.log(`Client disconnected: ${socket.id}`);
    })
})

httpServer.listen(3000, ()=> console.log("Server running on 3000 port"));
