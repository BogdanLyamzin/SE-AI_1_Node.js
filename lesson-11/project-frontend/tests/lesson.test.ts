import assert from "node:assert/strict";
import { createServer } from "node:http";
import { once } from "node:events";
import { createRequire } from "node:module";
import { mkdir, mkdtemp, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { test } from "node:test";
import React from "react";
import { create, act, type ReactTestRenderer } from "react-test-renderer";
import ts from "typescript";
import { Server } from "socket.io";
import { lessonSource } from "./lesson-stages";

const require = createRequire(import.meta.url);
const chatPath = path.resolve("src/app/chat/page.tsx");

test(
  "lesson draft and manual additions at steps 3, 5, 7, 8",
  { timeout: 180000 },
  async (t) => {
    (globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;
    const original = await readFile(chatPath, "utf8");
    await mkdir(".test-output", { recursive: true });
    const output = await mkdtemp(path.resolve(".test-output/lesson-manual-"));
    await writeFile(
      path.join(output, "shell-stub.cjs"),
      "let ready = true; exports.setReady = value => { ready = value; }; exports.AppShell = ({children}) => ready ? children : null;",
    );
    const shell = require(path.join(output, "shell-stub.cjs"));

    // The working draft contains only the React form, even inside comments.
    assert.doesNotMatch(
      original,
      /socket\.io-client|\buseEffect\b|\buseRef\b|socketRef|ChatMessage|\bmessages\b|LESSON_|\.emit\(|\.connect\(|\.on\(/,
    );
    assert.equal(
      lessonSource(original, 7),
      lessonSource(original, 8),
      "broadcasting requires no frontend edits",
    );
    const configFile = ts.readConfigFile("tsconfig.json", ts.sys.readFile);
    const config = ts.parseJsonConfigFileContent(
      configFile.config,
      ts.sys,
      process.cwd(),
    );

    let mode: "echo" | "others" | "all" = "echo";
    let sequence = 0;
    let connectionCount = 0;
    let disconnectionCount = 0;
    const received: { text: string }[] = [];
    const http = createServer();
    const io = new Server(http);
    io.on("connection", (socket) => {
      connectionCount++;
      socket.on("disconnect", () => {
        disconnectionCount++;
      });
      socket.on("chat:send", (payload: { text: string }) => {
        received.push(payload);
        const message = {
          id: String(++sequence),
          author: socket.id,
          text: payload.text,
          timestamp: Date.now(),
        };
        if (mode === "all") io.emit("chat:message", message);
        else if (mode === "others")
          socket.broadcast.emit("chat:message", message);
        else socket.emit("chat:message", message);
      });
    });
    http.listen(0, "127.0.0.1");
    await once(http, "listening");
    const fixtureUrl =
      "http://127.0.0.1:" + (http.address() as { port: number }).port;

    async function until(predicate: () => boolean, label: string) {
      const deadline = Date.now() + 5000;
      while (!predicate() && Date.now() < deadline)
        await act(async () => {
          await new Promise((resolve) => setTimeout(resolve, 20));
        });
      assert.ok(predicate(), label);
    }
    const messageTexts = (renderer: ReactTestRenderer) =>
      renderer.root
        .findAllByProps({ className: "chat-message" })
        .map((item) => item.findByType("p").props.children);
    async function submit(renderer: ReactTestRenderer, text: string) {
      await act(async () => {
        renderer.root
          .findByProps({ id: "message" })
          .props.onChange({ target: { value: text } });
      });
      let prevented = false;
      await act(async () => {
        renderer.root.findByType("form").props.onSubmit({
          preventDefault() {
            prevented = true;
          },
        });
      });
      assert.ok(prevented, "submission does not navigate");
    }

    const oldError = console.error;
    const oldLog = console.log;
    console.error = (...args) => {
      if (!String(args[0]).includes("react-test-renderer is deprecated"))
        oldError(...args);
    };
    console.log = (...args) => {
      if (!["Connected:", "Disconnected"].includes(String(args[0])))
        oldLog(...args);
    };

    try {
      for (const step of [0, 3, 5, 7, 8])
        await t.test(
          step === 0 ? "initial React form, no socket" : "step " + step,
          async () => {
            const source = lessonSource(original, step);
            const stagePath = path.join(output, "step-" + step + ".tsx");
            await writeFile(stagePath, source);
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

            // Only test copies use the isolated server and bypass the HTTP-auth shell.
            const runtime = source
              .replace('"@/components/app-shell"', '"./shell-stub.cjs"')
              .replace('"http://localhost:3000"', JSON.stringify(fixtureUrl));
            const emitted = ts.transpileModule(runtime, {
              compilerOptions: {
                module: ts.ModuleKind.CommonJS,
                jsx: ts.JsxEmit.ReactJSX,
                target: ts.ScriptTarget.ES2020,
                esModuleInterop: true,
              },
            }).outputText;
            const runtimePath = path.join(output, "step-" + step + ".cjs");
            await writeFile(runtimePath, emitted);
            const ChatPage = require(runtimePath).default;
            const connectionsBefore = connectionCount;
            const disconnectsBefore = disconnectionCount;
            const eventsBefore = received.length;
            let first!: ReactTestRenderer;
            let second: ReactTestRenderer | undefined;
            try {
              shell.setReady(false);
              await act(async () => {
                first = create(
                  React.createElement(
                    React.StrictMode,
                    null,
                    React.createElement(ChatPage),
                  ),
                );
              });
              await act(async () => {
                await new Promise((resolve) => setTimeout(resolve, 100));
              });
              assert.equal(
                first.root.findAll(
                  (node) =>
                    typeof node.type === "function" &&
                    node.type.name === "ChatConnection",
                ).length,
                0,
                "ChatConnection is not mounted while AppShell restores authorization",
              );
              assert.equal(
                connectionCount,
                connectionsBefore,
                "no socket before authorization is restored",
              );
              shell.setReady(true);
              await act(async () => {
                first.update(
                  React.createElement(
                    React.StrictMode,
                    null,
                    React.createElement(ChatPage),
                  ),
                );
              });
              assert.equal(
                first.root.findAll(
                  (node) =>
                    typeof node.type === "function" &&
                    node.type.name === "ChatConnection",
                ).length,
                1,
                "ChatConnection mounts after AppShell renders its children",
              );
              assert.equal(
                first.root.findAllByProps({ className: "chat-composer" })
                  .length,
                1,
                "form visible at every step",
              );
              assert.equal(
                first.root.findByProps({ id: "message" }).props.disabled,
                undefined,
                "input independent of a socket",
              );
              assert.equal(
                first.root.findByProps({ type: "submit" }).props.disabled,
                true,
              );
              assert.deepEqual(messageTexts(first), []);
              await submit(first, "   ");
              assert.equal(
                received.length,
                eventsBefore,
                "blank text is not emitted",
              );

              if (step === 0) {
                await submit(first, "Початкова форма");
                assert.equal(
                  first.root.findByProps({ id: "message" }).props.value,
                  "",
                  "draft clears its input",
                );
                await act(async () => {
                  await new Promise((resolve) => setTimeout(resolve, 100));
                });
                assert.equal(
                  connectionCount,
                  connectionsBefore,
                  "draft never creates a connection",
                );
                return;
              }

              await until(() => io.sockets.sockets.size === 1, "connected");
              if (step === 3) {
                await submit(first, "Форма без надсилання");
                assert.equal(received.length, eventsBefore);
                assert.equal(
                  first.root.findByProps({ id: "message" }).props.value,
                  "",
                );
                return;
              }

              const text = "Повідомлення кроку " + step;
              await submit(first, text);
              await until(
                () => received.length === eventsBefore + 1,
                "chat:send received",
              );
              assert.deepEqual(received.at(-1), { text });
              assert.equal(
                first.root.findByProps({ id: "message" }).props.value,
                "",
              );
              if (step === 5) {
                assert.deepEqual(
                  messageTexts(first),
                  [],
                  "step 5 does not render server messages",
                );
                return;
              }

              await until(
                () => messageTexts(first).includes(text),
                "server message rendered",
              );
              const list = first.root.findByProps({
                className: "chat-messages",
              });
              assert.equal(list.type, "ul");
              const item = list.findByType("li");
              assert.ok(item.findByType("strong").props.children);
              assert.ok(item.findByType("time").props.children);
              if (step === 8) {
                await act(async () => {
                  second = create(React.createElement(ChatPage));
                });
                await until(
                  () => io.sockets.sockets.size === 2,
                  "second browser connected",
                );
                await submit(first, "Тільки автор");
                await until(
                  () => messageTexts(first).includes("Тільки автор"),
                  "socket.emit reaches sender",
                );
                assert.ok(!messageTexts(second!).includes("Тільки автор"));

                mode = "others";
                await submit(first, "Тільки інші");
                await until(
                  () => messageTexts(second!).includes("Тільки інші"),
                  "broadcast reaches other browser",
                );
                assert.ok(!messageTexts(first).includes("Тільки інші"));

                mode = "all";
                await submit(first, "Усі учасники");
                await until(
                  () =>
                    messageTexts(first).includes("Усі учасники") &&
                    messageTexts(second!).includes("Усі учасники"),
                  "io.emit reaches both browsers",
                );
                assert.equal(
                  messageTexts(first).filter((text) => text === "Усі учасники")
                    .length,
                  1,
                  "Strict Mode leaves no duplicate listeners",
                );
              }
            } finally {
              await act(async () => {
                first?.unmount();
                second?.unmount();
              });
              await until(
                () => io.sockets.sockets.size === 0,
                "unmount disconnects sockets",
              );
              if (step >= 3)
                assert.ok(
                  disconnectionCount > disconnectsBefore,
                  "server observed disconnect",
                );
              mode = "echo";
              shell.setReady(true);
              assert.equal(
                await readFile(chatPath, "utf8"),
                original,
                "working source unchanged",
              );
            }
          },
        );
    } finally {
      console.error = oldError;
      console.log = oldLog;
      await new Promise<void>((resolve) => io.close(() => resolve()));
      http.closeAllConnections();
    }
  },
);
