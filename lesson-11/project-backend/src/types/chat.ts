export type ChatMessage = {
  id: string;
  authorId: number;
  author: string;
  text: string;
  timestamp: number;
};

export interface ClientToServerEvents {
  "chat:send": (data: { text: string }) => void;
}

export interface ServerToClientEvents {
  "chat:message": (message: ChatMessage) => void;
}

export interface SocketData {
  user: {
    id: number;
    username: string;
  };
}
