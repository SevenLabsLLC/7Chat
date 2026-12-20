import { Injectable } from "@nestjs/common";
import type { Server, Socket } from "socket.io";

/**
 * Tracks live Socket.IO connections so HTTP session and membership changes
 * can drop them. Message events go to user rooms; community rooms are only
 * for presence.
 */
@Injectable()
export class SocketSessionRegistry {
  private io?: Server;

  attach(io: Server): void {
    this.io = io;
  }

  disconnectUser(userId: string): void {
    this.forUser(userId, (socket) => socket.disconnect(true));
  }

  disconnectToken(token: string): void {
    if (!this.io) return;
    for (const socket of this.io.sockets.sockets.values()) {
      if (socket.data.sessionToken === token) socket.disconnect(true);
    }
  }

  leaveCommunity(userId: string, communityId: string): void {
    this.forUser(userId, (socket) => {
      void socket.leave(`community:${communityId}`);
    });
  }

  private forUser(userId: string, visit: (socket: Socket) => void): void {
    if (!this.io) return;
    for (const socket of this.io.sockets.sockets.values()) {
      if (socket.data.userId === userId) visit(socket);
    }
  }
}
