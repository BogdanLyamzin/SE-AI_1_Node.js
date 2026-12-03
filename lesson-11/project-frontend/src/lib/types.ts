export type User = {
  id: number;
  username: string;
  email: string;
  name?: string;
  createdAt?: string;
};
export type Tokens = { accessToken: string; refreshToken: string };
export type LoginResponse = Tokens & { user: User };
export type Credentials = { email: string; password: string };
export type Registration = Credentials & { username: string; name: string };
export type Category = { id: number; name: string };
export type Contact = {
  id: number;
  name: string;
  email: string;
  phone: string;
  photo: string | null;
  createdAt: string;
  category_id: number;
  user_id: number;
  category?: Category;
};
export type ContactFields = Pick<
  Contact,
  "name" | "email" | "phone" | "category_id"
>;
export type ContactsResponse = {
  contacts: Contact[];
  pagination: {
    totalItems: number;
    totalPages: number;
    page: number;
    limit: number;
  };
};
export type RoomId = "general" | "frontend" | "backend";
export type ChatMessage = {
  id: string;
  authorId?: number;
  author: string;
  text: string;
  timestamp: number;
  roomId?: RoomId;
};
export interface ClientToServerEvents {
  "chat:send": (payload: { text: string; roomId?: RoomId }) => void;
  "chat:join": (roomId: RoomId) => void;
  "chat:leave": (roomId: RoomId) => void;
}
export interface ServerToClientEvents {
  "chat:message": (message: ChatMessage) => void;
  "chat:error": (message: string) => void;
}
