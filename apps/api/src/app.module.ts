import { DynamicModule, Global, Module } from "@nestjs/common";
import type { ApiEnv } from "@7chat/config";
import { AdminModule } from "./admin/admin.module";
import { AuthModule } from "./auth/auth.module";
import { CommunitiesModule } from "./communities/communities.module";
import { API_ENV } from "./env";
import { FriendsModule } from "./friends/friends.module";
import { HealthModule } from "./health/health.module";
import { MessagesModule } from "./messages/messages.module";
import { PrismaModule } from "./prisma/prisma.module";
import { RealtimeModule } from "./realtime/realtime.module";
import { RedisModule } from "./redis/redis.module";
import { UsersModule } from "./users/users.module";

@Global()
@Module({})
export class EnvModule {
  static register(env: ApiEnv): DynamicModule {
    return {
      module: EnvModule,
      global: true,
      providers: [{ provide: API_ENV, useValue: env }],
      exports: [API_ENV],
    };
  }
}

@Module({})
export class AppModule {
  static register(env: ApiEnv): DynamicModule {
    return {
      module: AppModule,
      imports: [
        EnvModule.register(env),
        PrismaModule,
        RedisModule,
        AuthModule,
        AdminModule,
        HealthModule,
        RealtimeModule,
        UsersModule,
        FriendsModule,
        MessagesModule,
        CommunitiesModule,
      ],
    };
  }
}
