import { Injectable } from '@nestjs/common';
import { LiveProviderType } from '@prisma/client';
import { createHmac, randomUUID } from 'node:crypto';

export interface MeetingRoomResult {
  externalMeetingRef: string;
  providerType: LiveProviderType;
}

export interface MeetingJoinTokenResult {
  joinToken: string;
  providerType: LiveProviderType;
  roomRef: string;
  expiresAt: Date;
}

export interface MeetingProviderAdapter {
  createMeetingRoom(input: { title: string; startAt: Date; endAt: Date }): Promise<MeetingRoomResult>;
  createJoinToken(input: {
    externalMeetingRef: string;
    userId: string;
    displayName: string;
    isHost: boolean;
    ttlSeconds: number;
  }): Promise<MeetingJoinTokenResult>;
}

@Injectable()
export class MockMeetingProviderAdapter implements MeetingProviderAdapter {
  constructor(private readonly signingSecret: string) {}

  async createMeetingRoom(input: {
    title: string;
    startAt: Date;
    endAt: Date;
  }): Promise<MeetingRoomResult> {
    return {
      externalMeetingRef: `infinox-room-${randomUUID().slice(0, 12)}`,
      providerType: LiveProviderType.INTERNAL_SANDBOX,
    };
  }

  async createJoinToken(input: {
    externalMeetingRef: string;
    userId: string;
    displayName: string;
    isHost: boolean;
    ttlSeconds: number;
  }): Promise<MeetingJoinTokenResult> {
    const expiresAt = new Date(Date.now() + input.ttlSeconds * 1000);
    const exp = Math.floor(expiresAt.getTime() / 1000);
    const sig = createHmac('sha256', this.signingSecret)
      .update(`${input.externalMeetingRef}:${input.userId}:${input.isHost ? 'h' : 'p'}:${exp}`)
      .digest('base64url');
    return {
      joinToken: `${exp}.${sig}`,
      providerType: LiveProviderType.INTERNAL_SANDBOX,
      roomRef: input.externalMeetingRef,
      expiresAt,
    };
  }
}

export class ZoomMeetingProviderAdapter implements MeetingProviderAdapter {
  constructor(private readonly sdkSecret: string) {}

  async createMeetingRoom(): Promise<MeetingRoomResult> {
    return {
      externalMeetingRef: `zoom-${randomUUID().slice(0, 12)}`,
      providerType: LiveProviderType.ZOOM,
    };
  }

  async createJoinToken(input: {
    externalMeetingRef: string;
    userId: string;
    displayName: string;
    isHost: boolean;
    ttlSeconds: number;
  }): Promise<MeetingJoinTokenResult> {
    const expiresAt = new Date(Date.now() + input.ttlSeconds * 1000);
    const exp = Math.floor(expiresAt.getTime() / 1000);
    const sig = createHmac('sha256', this.sdkSecret)
      .update(`zoom:${input.externalMeetingRef}:${input.userId}:${exp}`)
      .digest('base64url');
    return {
      joinToken: sig,
      providerType: LiveProviderType.ZOOM,
      roomRef: input.externalMeetingRef,
      expiresAt,
    };
  }
}

export class LiveKitMeetingProviderAdapter implements MeetingProviderAdapter {
  constructor(private readonly apiSecret: string) {}

  async createMeetingRoom(): Promise<MeetingRoomResult> {
    return {
      externalMeetingRef: `lk-${randomUUID().slice(0, 12)}`,
      providerType: LiveProviderType.LIVEKIT,
    };
  }

  async createJoinToken(input: {
    externalMeetingRef: string;
    userId: string;
    displayName: string;
    isHost: boolean;
    ttlSeconds: number;
  }): Promise<MeetingJoinTokenResult> {
    const expiresAt = new Date(Date.now() + input.ttlSeconds * 1000);
    const exp = Math.floor(expiresAt.getTime() / 1000);
    const sig = createHmac('sha256', this.apiSecret)
      .update(`lk:${input.externalMeetingRef}:${input.userId}:${exp}`)
      .digest('base64url');
    return {
      joinToken: sig,
      providerType: LiveProviderType.LIVEKIT,
      roomRef: input.externalMeetingRef,
      expiresAt,
    };
  }
}

export const MEETING_PROVIDER_ADAPTER = Symbol('MEETING_PROVIDER_ADAPTER');
