import { ArgumentsHost, Catch, ExceptionFilter, HttpException, HttpStatus } from "@nestjs/common";
import type { ApiEnv } from "@7chat/config";
import type { Response } from "express";

@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  constructor(private readonly env: ApiEnv) {}

  catch(exception: unknown, host: ArgumentsHost): void {
    if (host.getType() !== "http") return;
    const response = host.switchToHttp().getResponse<Response>();

    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      const body = exception.getResponse();
      if (typeof body === "string") {
        response.status(status).json({ statusCode: status, error: exception.name, message: body });
        return;
      }
      const record = body as Record<string, unknown>;
      response.status(status).json({
        statusCode: status,
        error: typeof record.error === "string" ? record.error : exception.name,
        message: record.message ?? exception.message,
        ...(record.issues ? { issues: record.issues } : {}),
      });
      return;
    }

    if (this.env.NODE_ENV !== "production") {
      console.error(exception);
    }
    response.status(HttpStatus.INTERNAL_SERVER_ERROR).json({
      statusCode: HttpStatus.INTERNAL_SERVER_ERROR,
      error: "Internal Server Error",
      message: "Unexpected error",
    });
  }
}
