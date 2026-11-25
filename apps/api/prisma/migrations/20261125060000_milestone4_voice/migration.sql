-- AlterEnum
ALTER TYPE "ChannelType" ADD VALUE 'voice';

-- CreateEnum
CREATE TYPE "VoiceRoomKind" AS ENUM ('channel', 'dm', 'group');

-- CreateTable
CREATE TABLE "VoiceParticipant" (
    "roomName" TEXT NOT NULL,
    "kind" "VoiceRoomKind" NOT NULL,
    "channelId" TEXT,
    "conversationId" TEXT,
    "userId" TEXT NOT NULL,
    "microphone" BOOLEAN NOT NULL DEFAULT true,
    "deafened" BOOLEAN NOT NULL DEFAULT false,
    "camera" BOOLEAN NOT NULL DEFAULT false,
    "screen" BOOLEAN NOT NULL DEFAULT false,
    "joinedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "seenAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "VoiceParticipant_pkey" PRIMARY KEY ("roomName","userId")
);

-- CreateIndex
CREATE INDEX "VoiceParticipant_channelId_idx" ON "VoiceParticipant"("channelId");

-- CreateIndex
CREATE INDEX "VoiceParticipant_conversationId_idx" ON "VoiceParticipant"("conversationId");

-- CreateIndex
CREATE INDEX "VoiceParticipant_userId_idx" ON "VoiceParticipant"("userId");

-- AddForeignKey
ALTER TABLE "VoiceParticipant" ADD CONSTRAINT "VoiceParticipant_channelId_fkey" FOREIGN KEY ("channelId") REFERENCES "Channel"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VoiceParticipant" ADD CONSTRAINT "VoiceParticipant_conversationId_fkey" FOREIGN KEY ("conversationId") REFERENCES "Conversation"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VoiceParticipant" ADD CONSTRAINT "VoiceParticipant_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
