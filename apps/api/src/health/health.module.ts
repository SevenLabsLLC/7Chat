import { Module } from "@nestjs/common";
import { HealthController } from "./health.controller";
import { RequestMetrics } from "./request-metrics";

@Module({
  controllers: [HealthController],
  providers: [RequestMetrics],
  exports: [RequestMetrics],
})
export class HealthModule {}
