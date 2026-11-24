import { INestApplication } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import { DocumentBuilder, SwaggerModule } from "@nestjs/swagger";
import cookieParser from "cookie-parser";
import type { NextFunction, Request, Response } from "express";
import helmet from "helmet";
import { parseCorsOrigins, resolveSwaggerEnabled, type ApiEnv } from "@7chat/config";
import { AppModule } from "./app.module";
import { AllExceptionsFilter } from "./common/http-exception.filter";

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
      strictTransportSecurity: env.NODE_ENV === "production" ? undefined : false,
    }),
  );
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

  if (resolveSwaggerEnabled(env)) {
    const config = new DocumentBuilder()
      .setTitle("7Chat API")
      .setDescription(
        "Milestone 1 covers health and authentication. Email verification, password reset, TOTP, and WebAuthn routes return 501. Messaging is not implemented.",
      )
      .setVersion("0.1.0")
      .addBearerAuth()
      .addCookieAuth(env.SESSION_COOKIE_NAME)
      .build();
    const document = SwaggerModule.createDocument(app, config);
    SwaggerModule.setup("api/docs", app, document);
  }

  return app;
}
