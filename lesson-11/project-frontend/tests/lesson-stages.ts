// Test-only additions from the teacher's plan. Never imported by the application.
export function lessonSource(original: string, step: number) {
  if (![0, 3, 5, 7, 8].includes(step))
    throw new Error(`Unknown lesson step: ${step}`);
  if (step === 0) return original;

  function replaceOnce(source: string, target: string, replacement: string) {
    if (source.split(target).length !== 2)
      throw new Error("Expected one insertion point: " + target);
    return source.replace(target, replacement);
  }

  const hooks =
    step >= 5 ? "useEffect, useRef, useState" : "useEffect, useState";
  let source = replaceOnce(
    original,
    'import { useState } from "react";',
    "import { " +
      hooks +
      ' } from "react";\nimport { io' +
      (step >= 5 ? ", type Socket" : "") +
      ' } from "socket.io-client";',
  );

  let connection = [
    "useEffect(() => {",
    '    const socket = io("http://localhost:3000", {',
    "      autoConnect: false,",
    "    });",
    "",
    '    socket.on("connect", () => {',
    '      console.log("Connected:", socket.id);',
    "    });",
    "",
    '    socket.on("disconnect", () => {',
    '      console.log("Disconnected");',
    "    });",
    "",
    "    socket.connect();",
    "",
    "    return () => {",
    "      socket.disconnect();",
    "    };",
    "  }, []);",
  ].join("\n");

  if (step >= 5) {
    connection = connection
      .replace(
        '    socket.on("connect",',
        '    socketRef.current = socket;\n\n    socket.on("connect",',
      )
      .replace(
        "      socket.disconnect();",
        "      socket.disconnect();\n      socketRef.current = null;",
      );
    connection =
      "const socketRef = useRef<Socket | null>(null);\n\n  " + connection;
    source = replaceOnce(
      source,
      "// TODO: надсилання повідомлення через Socket.IO",
      ['socketRef.current?.emit("chat:send", {', "      text,", "    });"].join(
        "\n",
      ),
    );
  }

  if (step >= 7) {
    source = replaceOnce(
      source,
      "export default function ChatPage()",
      [
        "type ChatMessage = {",
        "  id: string;",
        "  author: string;",
        "  text: string;",
        "  timestamp: number;",
        "};",
        "",
        "export default function ChatPage()",
      ].join("\n"),
    );
    source = replaceOnce(
      source,
      '  const [text, setText] = useState("");',
      '  const [text, setText] = useState("");\n  const [messages, setMessages] = useState<ChatMessage[]>([]);',
    );
    connection = connection.replace(
      "    socket.connect();",
      [
        '    socket.on("chat:message", (message: ChatMessage) => {',
        "      setMessages((prevMessages) => [...prevMessages, message]);",
        "    });",
        "",
        "    socket.connect();",
      ].join("\n"),
    );
    source = replaceOnce(
      source,
      "{/* TODO: список повідомлень */}",
      [
        '<ul className="chat-messages">',
        "              {messages.map((message) => (",
        '                <li key={message.id} className="chat-message">',
        "                  <strong>{message.author}</strong>",
        "                  <p>{message.text}</p>",
        "                  <time>{new Date(message.timestamp).toLocaleTimeString()}</time>",
        "                </li>",
        "              ))}",
        "            </ul>",
      ].join("\n"),
    );
  }

  // Step 8 changes only the server; its frontend source equals step 7.
  return replaceOnce(source, "// TODO: підключення Socket.IO", connection);
}
