import { INestApplication } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import { DocumentBuilder, SwaggerModule } from "@nestjs/swagger";
import cookieParser from "cookie-parser";
import type { NextFunction, Request, Response } from "express";
import helmet from "helmet";
import { parseCorsOrigins, resolveSwaggerEnabled, type ApiEnv } from "@7chat/config";
import { AppModule } from "./app.module";
import { AllExceptionsFilter } from "./common/http-exception.filter";
import { apiContentSecurityPolicy } from "./common/security-headers";
import { RequestMetrics } from "./health/request-metrics";
import { RealtimeGateway, socketServer } from "./realtime/realtime.gateway";

export async function createApp(env: ApiEnv): Promise<INestApplication> {
  const app = await NestFactory.create(AppModule.register(env), {
    logger: env.NODE_ENV === "test" ? ["error", "warn"] : ["log", "error", "warn"],
  });

  app.setGlobalPrefix("api/v1");
  app.use(cookieParser());
  app.use(
    helmet({
      contentSecurityPolicy: false,
      crossOriginResourcePolicy: { policy: "cross-origin" },
      frameguard: { action: "deny" },
      strictTransportSecurity: env.NODE_ENV === "production" ? undefined : false,
    }),
  );
  const metrics = app.get(RequestMetrics);
  const swaggerEnabled = resolveSwaggerEnabled(env);
  app.use((req: Request, res: Response, next: NextFunction) => {
    res.setHeader("Content-Security-Policy", apiContentSecurityPolicy(swaggerEnabled));
    const openMetrics = req.path === "/api/v1/health" || req.path === "/api/v1/metrics";
    res.setHeader("Cache-Control", openMetrics ? "no-store" : "private, no-store");
    res.on("finish", () => metrics.record(req.method, res.statusCode));
    next();
  });
  if (env.TRUST_PROXY) {
    app.getHttpAdapter().getInstance().set("trust proxy", 1);
  }

  const origins = parseCorsOrigins(env.CORS_ORIGINS);
  app.use((req: Request, res: Response, next: NextFunction) => {
    const origin = req.header("origin");
    if (origin && !origins.includes(origin)) {
      res.status(403).json({
        statusCode: 403,
        error: "Forbidden",
        message: "Origin not allowed",
      });
      return;
    }
    next();
  });
  app.enableCors({
    origin: origins,
    credentials: true,
  });
  app.useGlobalFilters(new AllExceptionsFilter(env));

  if (swaggerEnabled) {
    const config = new DocumentBuilder()
      .setTitle("7Chat API")
      .setDescription(
        "7Chat HTTP API. Communities, text, attachments, reactions, threads, Postgres message search, in-app notifications, forum channels, polls, bookmarks, moderation, email verification, password reset, profile and community images, and staff admin routes. Socket.IO is served by this process at /socket.io. Mail is queued for the worker. Uploaded files are not malware-scanned. Keyword filtering is a list, not a machine-learning moderator. TOTP and WebAuthn return 501. Web push and notification email are not sent. A hidden browser tab may show a local notification after the user allows it on the notifications page. Messages are not end-to-end encrypted.",
      )
      .setVersion("0.7.0")
      .addBearerAuth()
      .addCookieAuth(env.SESSION_COOKIE_NAME)
      .build();
    const document = SwaggerModule.createDocument(app, config);
    SwaggerModule.setup("api/docs", app, document);
  }

  const gateway = app.get(RealtimeGateway);
  gateway.attach(socketServer(app.getHttpServer(), parseCorsOrigins(env.CORS_ORIGINS)));

  return app;
}
