import { Module } from "@nestjs/common";
import { SocketSessionRegistry } from "./socket-session.registry";

@Module({
  providers: [SocketSessionRegistry],
  exports: [SocketSessionRegistry],
})
export class SocketSessionModule {}
