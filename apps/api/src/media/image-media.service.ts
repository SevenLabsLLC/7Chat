import { BadRequestException, ForbiddenException, HttpException, HttpStatus, Inject, Injectable, NotFoundException } from "@nestjs/common";
import type { ApiEnv } from "@7chat/config";
import type { Readable } from "node:stream";
import { AccessService } from "../access/access.service";
import type { UploadedFile } from "../attachments/attachments.service";
import { OBJECT_STORAGE, type ObjectStorage } from "../attachments/storage";
import { API_ENV } from "../env";
import { Permission } from "@7chat/permissions";
import { PrismaService } from "../prisma/prisma.service";
import { throwIfRedisRateLimitUnavailable } from "../redis/rate-limit";
import { RedisService } from "../redis/redis.service";
import { encodeProfileImage, ImageEncodeError, variantNames, type ImageShape } from "./encode-image";
import { inspectImage } from "./image-bytes";
import {
  assertMediaId,
  isStoredMediaUrl,
  manifestKey,
  mediaPath,
  variantKey,
  type MediaKind,
  type MediaOwner,
} from "./media-paths";

interface StoredVariant {
  name: string;
  width: number;
  height: number;
  bytes: number;
}

interface MediaManifest {
  variants: StoredVariant[];
}

export interface OpenedImage {
  stream: Readable;
  contentType: "image/webp";
  sizeBytes: number;
  filename: string;
}

@Injectable()
export class ImageMediaService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: AccessService,
    private readonly redis: RedisService,
    @Inject(OBJECT_STORAGE) private readonly storage: ObjectStorage,
    @Inject(API_ENV) private readonly env: ApiEnv,
  ) {}

  async replaceUser(userId: string, kind: "avatar" | "banner", file: UploadedFile) {
    await this.store(userId, "users", userId, kind, file, kind === "banner" ? "banner" : "square");
    return this.prisma.user.update({
      where: { id: userId },
      data: kind === "avatar" ? { avatarUrl: mediaPath("users", userId, kind) } : { bannerUrl: mediaPath("users", userId, kind) },
    });
  }

  async clearUser(userId: string, kind: "avatar" | "banner") {
    const current = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!current) throw new NotFoundException("User not found");
    const previous = kind === "avatar" ? current.avatarUrl : current.bannerUrl;
    const updated = await this.prisma.user.update({
      where: { id: userId },
      data: kind === "avatar" ? { avatarUrl: null } : { bannerUrl: null },
    });
    await this.discardIfStored(previous, "users", userId, kind);
    return updated;
  }

  async replaceCommunity(actorId: string, communityId: string, kind: "icon" | "banner", file: UploadedFile) {
    await this.access.assertCommunity(actorId, communityId, Permission.ManageCommunity);
    await this.store(actorId, "communities", communityId, kind, file, kind === "banner" ? "banner" : "square");
    await this.prisma.community.update({
      where: { id: communityId },
      data: kind === "icon" ? { iconUrl: mediaPath("communities", communityId, kind) } : { bannerUrl: mediaPath("communities", communityId, kind) },
    });
  }

  async clearCommunity(actorId: string, communityId: string, kind: "icon" | "banner") {
    await this.access.assertCommunity(actorId, communityId, Permission.ManageCommunity);
    const current = await this.prisma.community.findUnique({ where: { id: communityId } });
    if (!current) throw new NotFoundException("Community not found");
    const previous = kind === "icon" ? current.iconUrl : current.bannerUrl;
    await this.prisma.community.update({
      where: { id: communityId },
      data: kind === "icon" ? { iconUrl: null } : { bannerUrl: null },
    });
    await this.discardIfStored(previous, "communities", communityId, kind);
  }

  async releaseIfReplaced(
    previous: string | null,
    next: string | null | undefined,
    owner: MediaOwner,
    id: string,
    kind: MediaKind,
  ): Promise<void> {
    if (next === undefined || next === previous) return;
    await this.discardIfStored(previous, owner, id, kind);
  }

  async discardIfStored(url: string | null, owner: MediaOwner, id: string, kind: MediaKind): Promise<void> {
    if (!isStoredMediaUrl(url, owner, id, kind)) return;
    await this.deleteFiles(owner, id, kind);
  }

  async open(
    viewerId: string,
    owner: MediaOwner,
    id: string,
    kind: MediaKind,
    size?: number,
  ): Promise<OpenedImage> {
    assertMediaId(id);
    await this.assertServable(viewerId, owner, id, kind);
    const manifest = await this.readManifest(owner, id, kind);
    const variant = pickVariant(manifest.variants, size);
    try {
      const stream = await this.storage.open(variantKey(owner, id, kind, variant.name));
      return {
        stream,
        contentType: "image/webp",
        sizeBytes: variant.bytes,
        filename: `${kind}.webp`,
      };
    } catch {
      throw new NotFoundException("Image not found");
    }
  }

  private async store(
    actorId: string,
    owner: MediaOwner,
    id: string,
    kind: MediaKind,
    file: UploadedFile,
    shape: ImageShape,
  ): Promise<void> {
    assertMediaId(id);
    const limit = await this.redis.hit(
      `upload:${actorId}`,
      this.env.UPLOAD_RATE_LIMIT_MAX,
      this.env.UPLOAD_RATE_LIMIT_WINDOW_SECONDS,
    );
    throwIfRedisRateLimitUnavailable(limit);
    if (!limit.allowed) {
      throw new HttpException(
        { message: "You are uploading too quickly", error: "Too Many Requests" },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
    if (!file.buffer || file.size <= 0) throw new BadRequestException("Choose a file");
    if (file.size > this.env.ATTACHMENT_MAX_BYTES || file.buffer.length > this.env.ATTACHMENT_MAX_BYTES) {
      throw new BadRequestException("File is too large");
    }
    const inspected = inspectImage(file.buffer, file.mimetype || "");
    if (!inspected.ok) {
      throw new BadRequestException(
        inspected.reason === "markup"
          ? "SVG and HTML files are not allowed."
          : "That file is not an allowed image. Use a png, jpeg, gif, or webp file.",
      );
    }
    let encoded;
    try {
      encoded = await encodeProfileImage(file.buffer, shape);
    } catch (error) {
      if (error instanceof ImageEncodeError) throw new BadRequestException(error.message);
      throw new BadRequestException("That image could not be read.");
    }
    if (encoded.length === 0) throw new BadRequestException("That image could not be read.");
    for (const variant of encoded) {
      if (shape === "square" && (variant.width > 512 || variant.height > 512)) {
        throw new BadRequestException("That image could not be resized.");
      }
      await this.storage.put(variantKey(owner, id, kind, variant.name), variant.bytes, "image/webp");
    }
    const manifest: MediaManifest = {
      variants: encoded.map((variant) => ({
        name: variant.name,
        width: variant.width,
        height: variant.height,
        bytes: variant.bytes.length,
      })),
    };
    await this.storage.put(manifestKey(owner, id, kind), Buffer.from(JSON.stringify(manifest)), "application/json");
    const kept = new Set(encoded.map((variant) => variant.name));
    await this.deleteNames(owner, id, kind, variantNames(shape).filter((name) => !kept.has(name)));
  }

  private async assertServable(viewerId: string, owner: MediaOwner, id: string, kind: MediaKind): Promise<void> {
    if (owner === "users") {
      if (kind !== "avatar" && kind !== "banner") throw new NotFoundException("Image not found");
      const user = await this.prisma.user.findUnique({
        where: { id },
        select: { avatarUrl: true, bannerUrl: true },
      });
      if (!user) throw new NotFoundException("Image not found");
      const url = kind === "avatar" ? user.avatarUrl : user.bannerUrl;
      if (!isStoredMediaUrl(url, "users", id, kind)) throw new NotFoundException("Image not found");
      return;
    }
    if (kind !== "icon" && kind !== "banner") throw new NotFoundException("Image not found");
    const community = await this.prisma.community.findUnique({
      where: { id },
      select: {
        visibility: true,
        ownerId: true,
        iconUrl: true,
        bannerUrl: true,
        members: { where: { userId: viewerId }, select: { userId: true }, take: 1 },
      },
    });
    if (!community) throw new NotFoundException("Image not found");
    const url = kind === "icon" ? community.iconUrl : community.bannerUrl;
    if (!isStoredMediaUrl(url, "communities", id, kind)) throw new NotFoundException("Image not found");
    const member = community.ownerId === viewerId || community.members.length > 0;
    if (community.visibility !== "public" && !member) {
      throw new ForbiddenException("You are not a member of this community");
    }
  }

  private async readManifest(owner: MediaOwner, id: string, kind: MediaKind): Promise<MediaManifest> {
    try {
      const stream = await this.storage.open(manifestKey(owner, id, kind));
      const body = await readStream(stream);
      const parsed = JSON.parse(body.toString("utf8")) as MediaManifest;
      if (!parsed || !Array.isArray(parsed.variants) || parsed.variants.length === 0) {
        throw new NotFoundException("Image not found");
      }
      const variants = parsed.variants.filter(
        (item) =>
          item &&
          typeof item.name === "string" &&
          /^[a-z0-9]+$/.test(item.name) &&
          Number.isInteger(item.width) &&
          item.width > 0 &&
          Number.isInteger(item.height) &&
          item.height > 0 &&
          Number.isInteger(item.bytes) &&
          item.bytes > 0,
      );
      if (variants.length === 0) throw new NotFoundException("Image not found");
      return { variants };
    } catch (error) {
      if (error instanceof NotFoundException) throw error;
      throw new NotFoundException("Image not found");
    }
  }

  private async deleteFiles(owner: MediaOwner, id: string, kind: MediaKind): Promise<void> {
    const shape: ImageShape = kind === "banner" ? "banner" : "square";
    await this.deleteNames(owner, id, kind, variantNames(shape));
    await this.storage.delete(manifestKey(owner, id, kind));
  }

  private async deleteNames(owner: MediaOwner, id: string, kind: MediaKind, names: readonly string[]): Promise<void> {
    await Promise.all(names.map((name) => this.storage.delete(variantKey(owner, id, kind, name))));
  }
}

function pickVariant(variants: StoredVariant[], size?: number): StoredVariant {
  const sorted = [...variants].sort((a, b) => a.width - b.width || a.height - b.height);
  const largest = sorted[sorted.length - 1];
  if (!largest) throw new NotFoundException("Image not found");
  if (!size) return largest;
  return sorted.find((item) => item.width >= size) ?? largest;
}

async function readStream(stream: Readable): Promise<Buffer> {
  const chunks: Buffer[] = [];
  for await (const chunk of stream) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }
  return Buffer.concat(chunks);
}
