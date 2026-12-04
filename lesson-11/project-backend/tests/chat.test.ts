import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Socket } from "socket.io";
import type {
  ClientToServerEvents,
  ServerToClientEvents,
  SocketData,
} from "../src/types/chat.ts";

const mocks = vi.hoisted(() => ({
  use: vi.fn(),
  on: vi.fn(),
  emit: vi.fn(),
  findUnique: vi.fn(),
  verifyToken: vi.fn(),
}));

// Exercise the entry point without opening a port or connecting to a database.
vi.mock("node:http", () => ({
  createServer: () => ({ listen: vi.fn() }),
}));
vi.mock("socket.io", () => ({
  Server: class {
    use = mocks.use;
    on = mocks.on;
    emit = mocks.emit;
  },
}));
vi.mock("../src/app.ts", () => ({ default: vi.fn() }));
vi.mock("../src/prisma.ts", () => ({
  prisma: { user: { findUnique: mocks.findUnique } },
}));
vi.mock("../src/utils/jwt.ts", () => ({ verifyToken: mocks.verifyToken }));

import "../src/index.ts";

type ChatSocket = Socket<
  ClientToServerEvents,
  ServerToClientEvents,
  Record<string, never>,
  SocketData
>;
const authenticate = mocks.use.mock.calls[0]![0] as (
  socket: ChatSocket,
  next: (error?: Error) => void,
) => Promise<void>;
const connection = mocks.on.mock.calls.find(([event]) => event === "connection")![1] as (
  socket: ChatSocket,
) => void;

function client(token: unknown) {
  return {
    id: "test-socket",
    handshake: { auth: { token } },
    data: {} as Partial<SocketData>,
    on: vi.fn(),
  };
}

describe("Socket.IO authentication and shared chat", () => {
  beforeEach(() => {
    mocks.findUnique.mockReset();
    mocks.verifyToken.mockReset();
    mocks.emit.mockClear();
    mocks.verifyToken.mockReturnValue({
      data: { sub: "1", type: "access" },
      error: null,
    });
  });

  it.each([undefined, null, "", 42])("rejects a missing or non-string token: %s", async (token) => {
    const next = vi.fn();
    await authenticate(client(token) as unknown as ChatSocket, next);
    expect(next).toHaveBeenCalledExactlyOnceWith(new Error("Missing token"));
    expect(mocks.verifyToken).not.toHaveBeenCalled();
    expect(mocks.findUnique).not.toHaveBeenCalled();
  });

  it.each([
    { data: null, error: new Error("jwt expired") },
    { data: { sub: "1", type: "refresh" }, error: null },
  ])("rejects invalid JWTs and refresh tokens", async (result) => {
    mocks.verifyToken.mockReturnValue(result);
    const next = vi.fn();
    await authenticate(client("token") as unknown as ChatSocket, next);
    expect(next).toHaveBeenCalledExactlyOnceWith(new Error("Invalid access token"));
    expect(mocks.findUnique).not.toHaveBeenCalled();
  });

  it.each(["abc", "0", "-1", "1.5", "9007199254740992"])("rejects invalid user ID: %s", async (sub) => {
    mocks.verifyToken.mockReturnValue({ data: { sub, type: "access" }, error: null });
    const next = vi.fn();
    await authenticate(client("token") as unknown as ChatSocket, next);
    expect(next).toHaveBeenCalledExactlyOnceWith(new Error("Invalid user ID"));
    expect(mocks.findUnique).not.toHaveBeenCalled();
  });

  it("rejects a deleted user", async () => {
    mocks.findUnique.mockResolvedValue(null);
    const next = vi.fn();
    await authenticate(client("token") as unknown as ChatSocket, next);
    expect(next).toHaveBeenCalledExactlyOnceWith(new Error("User not found"));
  });

  it("completes authentication with an error when the database fails", async () => {
    mocks.findUnique.mockRejectedValue(new Error("Database unavailable"));
    const next = vi.fn();
    await authenticate(client("token") as unknown as ChatSocket, next);
    expect(next).toHaveBeenCalledExactlyOnceWith(new Error("Authentication failed"));
  });

  it("broadcasts a message using the authenticated author rather than client-supplied identity", async () => {
    const user = { id: 1, username: "Anna" };
    mocks.findUnique.mockResolvedValue(user);
    const socket = client("token");
    const next = vi.fn();
    await authenticate(socket as unknown as ChatSocket, next);
    expect(next).toHaveBeenCalledExactlyOnceWith();
    expect(socket.data.user).toEqual(user);
    expect(mocks.findUnique).toHaveBeenCalledExactlyOnceWith({
      where: { id: 1 },
      select: { id: true, username: true },
    });

    connection(socket as unknown as ChatSocket);
    const send = socket.on.mock.calls.find(([event]) => event === "chat:send")![1] as ClientToServerEvents["chat:send"];
    const payload = { text: "Привіт!", authorId: 99, author: "Imposter" };
    send(payload);

    expect(mocks.emit).toHaveBeenCalledExactlyOnceWith("chat:message", {
      id: expect.stringMatching(/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/),
      authorId: 1,
      author: "Anna",
      text: "Привіт!",
      timestamp: expect.any(Number),
    });
    expect(mocks.findUnique).toHaveBeenCalledTimes(1);
  });
});
