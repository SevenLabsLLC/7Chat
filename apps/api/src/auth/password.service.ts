import { Inject, Injectable, OnModuleInit } from "@nestjs/common";
import type { ApiEnv } from "@7chat/config";
import argon2 from "argon2";
import { API_ENV } from "../env";

@Injectable()
export class PasswordService implements OnModuleInit {
  private dummyHash = "";

  constructor(@Inject(API_ENV) private readonly env: ApiEnv) {}

  async onModuleInit(): Promise<void> {
    this.dummyHash = await this.hash("7chat-dummy-password");
  }

  options(): argon2.Options {
    return {
      type: argon2.argon2id,
      memoryCost: this.env.ARGON2_MEMORY_KIB,
      timeCost: this.env.ARGON2_TIME_COST,
      parallelism: this.env.ARGON2_PARALLELISM,
    };
  }

  hash(password: string): Promise<string> {
    return argon2.hash(password, this.options());
  }

  async verify(hash: string, password: string): Promise<boolean> {
    try {
      return await argon2.verify(hash, password);
    } catch {
      return false;
    }
  }

  /** Used when the account does not exist so login timing stays close to a real verify. */
  async verifyDummy(password: string): Promise<void> {
    const hash = this.dummyHash || (await this.hash("7chat-dummy-password"));
    await this.verify(hash, password);
  }
}
