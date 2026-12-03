import assert from "node:assert/strict";
import { createServer } from "node:http";
import { once } from "node:events";
import { createRequire } from "node:module";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { test } from "node:test";
import React from "react";
import { create, act, type ReactTestRenderer } from "react-test-renderer";
import ts from "typescript";
import { Server } from "socket.io";
import { lessonSource } from "./lesson-stages";

const require = createRequire(import.meta.url);
const output = path.resolve(".test-output");
const chatPath = path.resolve("src/app/chat/page.tsx");
const jwt = (label: string, seconds = 3600) =>
  `eyJhbGciOiJub25lIn0.${Buffer.from(JSON.stringify({ sub: "1", type: "access", exp: Math.floor(Date.now() / 1000) + seconds, label })).toString("base64url")}.test-only`;

test(
  "lesson 5–11: cumulative TypeScript and rendered client against isolated Socket.IO",
  { timeout: 180000 },
  async (t) => {
    (globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;
    const original = await readFile(chatPath, "utf8");
    await mkdir(output, { recursive: true });
    await writeFile(
      path.join(output, "auth-stub.cjs"),
      'exports.useAuth = () => ({user: {id: 1, username: "teacher", email: "teacher@example.com"}});',
    );
    await writeFile(
      path.join(output, "shell-stub.cjs"),
      "exports.AppShell = ({children}) => children;",
    );
    let mode = "echo";
    let sequence = 0;
    let rejectedConnections = false;
    let expectedToken = jwt("initial");
    let stage = 5;
    let refreshCount = 0;
    const handshakes: unknown[] = [];
    const sent: { text: string; roomId?: string }[] = [];
    const leaves: string[] = [];
    const http = createServer(async (req, res) => {
      if (req.url === "/api/auth/refresh") {
        let body = "";
        for await (const chunk of req) body += chunk;
        assert.deepEqual(JSON.parse(body), { refreshToken: "fixture-refresh" });
        refreshCount++;
        expectedToken = jwt(`rotated-${refreshCount}`);
        res.setHeader("Content-Type", "application/json");
        res.end(
          JSON.stringify({
            accessToken: expectedToken,
            refreshToken: "fixture-refresh",
          }),
        );
      } else {
        res.statusCode = 404;
        res.end();
      }
    });
    const io = new Server(http);
    io.use((socket, next) => {
      handshakes.push(socket.handshake.auth);
      if (rejectedConnections) return next(new Error("fixture refusal"));
      if (stage === 11 && socket.handshake.auth.token !== expectedToken) {
        const error = Object.assign(new Error("jwt expired"), {
          data: { code: "TOKEN_EXPIRED" },
        });
        return next(error);
      }
      next();
    });
    io.on("connection", (socket) => {
      socket.on("chat:join", (room) => {
        if (["general", "frontend", "backend"].includes(room))
          void socket.join(room);
      });
      socket.on("chat:leave", (room) => {
        leaves.push(room);
        void socket.leave(room);
      });
      socket.on("chat:send", (payload) => {
        sent.push(payload);
        if (payload.text === "error") {
          socket.emit("chat:error", "fixture validation error");
          return;
        }
        const message = {
          id: String(++sequence),
          author: stage === 11 ? "Викладач" : socket.id,
          authorId: stage === 11 ? 1 : undefined,
          text: payload.text,
          timestamp: Date.now(),
          roomId: payload.roomId,
        };
        if (stage >= 10) {
          if (!socket.rooms.has(payload.roomId)) {
            socket.emit("chat:error", "join first");
            return;
          }
          io.to(payload.roomId).emit("chat:message", message);
        } else if (mode === "all") io.emit("chat:message", message);
        else if (mode === "others")
          socket.broadcast.emit("chat:message", message);
        else socket.emit("chat:message", message);
      });
    });
    http.listen(0, "127.0.0.1");
    await once(http, "listening");
    process.env.NEXT_PUBLIC_BACKEND_URL = `http://127.0.0.1:${(http.address() as { port: number }).port}`;
    const { setTokens, getTokens } = await import("../src/lib/tokens");
    const apiModule = await import("../src/lib/api");

    async function until(predicate: () => boolean, label: string) {
      const deadline = Date.now() + 7000;
      while (!predicate() && Date.now() < deadline)
        await act(async () => {
          await new Promise((resolve) => setTimeout(resolve, 25));
        });
      assert.ok(predicate(), label);
    }
    const json = (renderer: ReactTestRenderer) =>
      JSON.stringify(renderer.toJSON());
    const has = (renderer: ReactTestRenderer, text: string) =>
      json(renderer).includes(text);
    async function send(renderer: ReactTestRenderer, text: string) {
      await act(async () => {
        renderer.root
          .findByProps({ id: "message" })
          .props.onChange({ target: { value: text } });
      });
      await act(async () => {
        renderer.root
          .findByType("form")
          .props.onSubmit({ preventDefault() {} });
      });
    }

    const oldError = console.error;
    console.error = (...args) => {
      if (!String(args[0]).includes("react-test-renderer is deprecated"))
        oldError(...args);
    };
    try {
      for (stage = 5; stage <= 11; stage++)
        await t.test(`stage ${stage}`, async () => {
          const activated = lessonSource(original, stage);
          const stagePath = path.join(output, `stage-${stage}.tsx`);
          await writeFile(stagePath, activated);
          const configFile = ts.readConfigFile(
            "tsconfig.json",
            ts.sys.readFile,
          );
          const config = ts.parseJsonConfigFileContent(
            configFile.config,
            ts.sys,
            process.cwd(),
          );
          const program = ts.createProgram([stagePath], {
            ...config.options,
            incremental: false,
            noEmit: true,
          });
          const diagnostics = ts.getPreEmitDiagnostics(program);
          assert.equal(
            diagnostics.length,
            0,
            ts.formatDiagnosticsWithColorAndContext(diagnostics, {
              getCurrentDirectory: () => process.cwd(),
              getNewLine: () => "\n",
              getCanonicalFileName: (value) => value,
            }),
          );
          if (stage === 8) {
            const invalid = activated.replace(
              'socket.emit("chat:send", payload);',
              'socket.emit("chat:send", { text: 123 });',
            );
            const invalidPath = path.join(output, "invalid-event.tsx");
            await writeFile(invalidPath, invalid);
            const invalidProgram = ts.createProgram([invalidPath], {
              ...config.options,
              incremental: false,
              noEmit: true,
            });
            assert.ok(
              ts
                .getPreEmitDiagnostics(invalidProgram)
                .some((item) => item.code === 2322),
              "typed emit rejects a numeric text",
            );
          }
          const runtime = activated
            .replace('"@/components/auth-provider"', '"./auth-stub.cjs"')
            .replace('"@/components/app-shell"', '"./shell-stub.cjs"');
          const emitted = ts.transpileModule(runtime, {
            compilerOptions: {
              module: ts.ModuleKind.CommonJS,
              jsx: ts.JsxEmit.ReactJSX,
              target: ts.ScriptTarget.ES2020,
              esModuleInterop: true,
            },
          }).outputText;
          const runtimePath = path.join(output, `stage-${stage}.cjs`);
          await writeFile(
            runtimePath,
            emitted + "\nexports.ChatConnection = ChatConnection;\n",
          );
          const { ChatConnection } = require(runtimePath);
          setTokens({
            accessToken: expectedToken,
            refreshToken: "fixture-refresh",
          });
          let first!: ReactTestRenderer;
          let second!: ReactTestRenderer;
          try {
            await act(async () => {
              first = create(
                React.createElement(
                  React.StrictMode,
                  null,
                  React.createElement(ChatConnection),
                ),
              );
            });
            if (stage === 5) {
              await act(async () => {
                await new Promise((resolve) => setTimeout(resolve, 150));
              });
              assert.equal(io.sockets.sockets.size, 0);
              assert.equal(first.root.findAllByType("form").length, 0);
              assert.ok(!has(first, "Кімнати"));
              return;
            }
            await until(
              () => has(first, "Ідентифікатор з’єднання:"),
              "connected status and socket.id",
            );
            assert.equal(
              first.root.findAllByType("form").length,
              stage >= 7 ? 1 : 0,
            );
            if (stage === 6) {
              const connection = [...io.sockets.sockets.values()][0];
              connection.conn.close();
              await until(
                () => has(first, "З’єднання втрачено"),
                "disconnect shown",
              );
              await until(
                () => has(first, "Ідентифікатор з’єднання:"),
                "automatically reconnected",
              );
              return;
            }
            await send(first, `echo-${stage}`);
            await until(
              () =>
                first.root.findAllByProps({
                  className: "chat-message chat-message-own",
                }).length === 1,
              "echo received and aligned right",
            );
            assert.deepEqual(
              sent.at(-1),
              stage >= 10
                ? { text: `echo-${stage}`, roomId: "general" }
                : { text: `echo-${stage}` },
            );
            await send(first, "error");
            await until(
              () => has(first, "Повідомлення не надіслано"),
              "chat:error shown",
            );
            if (stage >= 9) {
              await act(async () => {
                second = create(React.createElement(ChatConnection));
              });
              await until(
                () => has(second, "Ідентифікатор з’єднання:"),
                "second tab connected",
              );
              mode = "all";
              await send(first, `everyone-${stage}`);
              await until(
                () =>
                  has(first, `everyone-${stage}`) &&
                  has(second, `everyone-${stage}`),
                "io.emit reaches both tabs",
              );
              if (stage === 9) {
                mode = "others";
                await send(first, "broadcast-only");
                await until(
                  () => has(second, "broadcast-only"),
                  "broadcast reaches other tab",
                );
                assert.ok(!has(first, "broadcast-only"));
                assert.equal(
                  second.root.findAllByProps({ className: "chat-message " })
                    .length,
                  2,
                  "other author's messages align left",
                );
              }
            }
            if (stage >= 10) {
              await act(async () => {
                first.root
                  .findAllByType("button")
                  .find((button) =>
                    button.props.children?.includes?.("Frontend"),
                  )!
                  .props.onClick();
              });
              await until(
                () => leaves.includes("general"),
                "left previous room",
              );
              assert.ok(
                !has(first, `everyone-${stage}`),
                "room switch clears history",
              );
              await send(first, "frontend-only");
              await until(
                () => has(first, "frontend-only"),
                "room message received",
              );
              assert.ok(
                !has(second, "frontend-only"),
                "general room does not receive frontend messages",
              );
              io.emit("chat:message", {
                id: "outsider",
                author: "outsider",
                text: "wrong-room",
                timestamp: Date.now(),
                roomId: "backend",
              });
              await act(async () => {
                await new Promise((resolve) => setTimeout(resolve, 60));
              });
              assert.ok(
                !has(first, "wrong-room"),
                "client filters another room",
              );
              const firstConnection = [...io.sockets.sockets.values()].find(
                (socket) => socket.rooms.has("frontend"),
              )!;
              firstConnection.conn.close();
              await until(
                () =>
                  [...io.sockets.sockets.values()].some((socket) =>
                    socket.rooms.has("frontend"),
                  ),
                "rejoin selected room after reconnect",
              );
            }
            if (stage === 11) {
              assert.ok(
                handshakes
                  .slice(-2)
                  .every(
                    (auth) => Object.keys(auth as object).join() === "token",
                  ),
                "only Access Token in auth",
              );
              const before = [...io.sockets.sockets.keys()];
              expectedToken = jwt("updated");
              await act(async () => {
                setTokens(
                  {
                    accessToken: expectedToken,
                    refreshToken: "fixture-refresh",
                  },
                  true,
                );
              });
              await until(
                () =>
                  io.sockets.sockets.size === 2 &&
                  [...io.sockets.sockets.keys()].every(
                    (id) => !before.includes(id),
                  ),
                "updated token reconnects both clients",
              );
              await until(
                () =>
                  [...io.sockets.sockets.values()].some((socket) =>
                    socket.rooms.has("frontend"),
                  ),
                "token reconnect rejoins room",
              );
              await act(async () => {
                setTokens(
                  {
                    accessToken: jwt("expired", -60),
                    refreshToken: "fixture-refresh",
                  },
                  true,
                );
              });
              await until(
                () => refreshCount >= 1 && io.sockets.sockets.size === 2,
                "expired token refreshes and reconnects",
              );
              assert.equal(
                refreshCount,
                1,
                "socket handshakes share HTTP refresh",
              );
              await act(async () => {
                setTokens(null);
              });
              await until(
                () => io.sockets.sockets.size === 0,
                "logout disconnects all sockets",
              );
              assert.equal(getTokens(), null);
            }
          } finally {
            await act(async () => {
              first?.unmount();
              second?.unmount();
            });
            await until(
              () => io.sockets.sockets.size === 0,
              "unmount cleans all connections in Strict Mode",
            );
            mode = "echo";
            leaves.length = 0;
          }
          assert.equal(
            await readFile(chatPath, "utf8"),
            original,
            "source file remains unchanged",
          );
        });
      // Відмова в handshake відображається на реально відрендереному клієнті.
      stage = 6;
      rejectedConnections = true;
      const { ChatConnection } = require(path.join(output, "stage-6.cjs"));
      let refused!: ReactTestRenderer;
      try {
        await act(async () => {
          refused = create(React.createElement(ChatConnection));
        });
        await until(
          () => has(refused, "Не вдалося підключитися"),
          "connect_error displayed",
        );
      } finally {
        await act(async () => refused?.unmount());
      }
      assert.equal(await readFile(chatPath, "utf8"), original);
    } finally {
      console.error = oldError;
      setTokens(null);
      await new Promise<void>((resolve) => io.close(() => resolve()));
      http.closeAllConnections();
    }
  },
);
