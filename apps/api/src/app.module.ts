import { DynamicModule, Global, Module } from "@nestjs/common";
import type { ApiEnv } from "@7chat/config";
import { AdminModule } from "./admin/admin.module";
import { AttachmentsModule } from "./attachments/attachments.module";
import { AuthModule } from "./auth/auth.module";
import { BookmarksModule } from "./bookmarks/bookmarks.module";
import { BotsModule } from "./bots/bots.module";
import { CommunitiesModule } from "./communities/communities.module";
import { API_ENV } from "./env";
import { ForumsModule } from "./forums/forums.module";
import { FriendsModule } from "./friends/friends.module";
import { HealthModule } from "./health/health.module";
import { MediaModule } from "./media/media.module";
import { MessagesModule } from "./messages/messages.module";
import { ModerationModule } from "./moderation/moderation.module";
import { NotificationsModule } from "./notifications/notifications.module";
import { PollsModule } from "./polls/polls.module";
import { PrismaModule } from "./prisma/prisma.module";
import { ReactionsModule } from "./reactions/reactions.module";
import { RealtimeModule } from "./realtime/realtime.module";
import { RedisModule } from "./redis/redis.module";
import { SearchModule } from "./search/search.module";
import { ThreadsModule } from "./threads/threads.module";
import { UsersModule } from "./users/users.module";
import { VoiceModule } from "./voice/voice.module";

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
        NotificationsModule,
        MessagesModule,
        MediaModule,
        ModerationModule,
        CommunitiesModule,
        AttachmentsModule,
        ReactionsModule,
        ThreadsModule,
        SearchModule,
        ForumsModule,
        PollsModule,
        BookmarksModule,
        BotsModule,
        VoiceModule,
      ],
    };
  }
}
