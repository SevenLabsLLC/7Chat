import {
  ScreenSharePresets,
  VideoPresets,
  type ScreenShareCaptureOptions,
  type TrackPublishOptions,
  type VideoCaptureOptions,
} from "livekit-client";

export const voiceQualityPresets = ["speech", "low", "medium", "high"] as const;

export type VoiceQualityPreset = (typeof voiceQualityPresets)[number];

export interface VoiceCaptureSetting {
  id: VoiceQualityPreset;
  label: string;
  /** What this client asks LiveKit to capture. Not a measured bitrate. */
  detail: string;
  camera?: {
    capture: VideoCaptureOptions;
    publish: TrackPublishOptions;
  };
  screen: {
    capture: ScreenShareCaptureOptions;
    publish: TrackPublishOptions;
  };
}

/**
 * Capture presets passed to LiveKit when a camera or screen track is published.
 * `adaptiveStream` and `dynacast` stay off on the room, so this is not adaptive bitrate.
 * Medium and high ask for simulcast layers. Speech and low set `simulcast: false`.
 */
export const voiceCaptureSettings: Record<VoiceQualityPreset, VoiceCaptureSetting> = {
  speech: {
    id: "speech",
    label: "Speech",
    detail: "Microphone only. Starting the camera switches to Low (360p, simulcast off).",
    screen: {
      capture: { audio: false, resolution: ScreenSharePresets.h720fps5.resolution },
      publish: { simulcast: false, screenShareEncoding: ScreenSharePresets.h720fps5.encoding },
    },
  },
  low: {
    id: "low",
    label: "Low",
    detail: "Camera 360p with simulcast off. Screen share 720p at 5 fps with simulcast off.",
    camera: {
      capture: { resolution: VideoPresets.h360.resolution },
      publish: { simulcast: false, videoEncoding: VideoPresets.h360.encoding },
    },
    screen: {
      capture: { audio: false, resolution: ScreenSharePresets.h720fps5.resolution },
      publish: { simulcast: false, screenShareEncoding: ScreenSharePresets.h720fps5.encoding },
    },
  },
  medium: {
    id: "medium",
    label: "Medium",
    detail: "Camera 540p plus 180p and 360p simulcast layers. Screen share 720p at 15 fps plus a 360p layer.",
    camera: {
      capture: { resolution: VideoPresets.h540.resolution },
      publish: {
        simulcast: true,
        videoEncoding: VideoPresets.h540.encoding,
        videoSimulcastLayers: [VideoPresets.h180, VideoPresets.h360],
      },
    },
    screen: {
      capture: { audio: false, resolution: ScreenSharePresets.h720fps15.resolution },
      publish: {
        simulcast: true,
        screenShareEncoding: ScreenSharePresets.h720fps15.encoding,
        screenShareSimulcastLayers: [ScreenSharePresets.h360fps3],
      },
    },
  },
  high: {
    id: "high",
    label: "High",
    detail: "Camera 720p plus 180p and 360p simulcast layers. Screen share 1080p at 15 fps plus a 720p layer.",
    camera: {
      capture: { resolution: VideoPresets.h720.resolution },
      publish: {
        simulcast: true,
        videoEncoding: VideoPresets.h720.encoding,
        videoSimulcastLayers: [VideoPresets.h180, VideoPresets.h360],
      },
    },
    screen: {
      capture: { audio: false, resolution: ScreenSharePresets.h1080fps15.resolution },
      publish: {
        simulcast: true,
        screenShareEncoding: ScreenSharePresets.h1080fps15.encoding,
        screenShareSimulcastLayers: [ScreenSharePresets.h720fps5],
      },
    },
  },
};
