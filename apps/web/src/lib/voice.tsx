import type { VoiceStateInput } from "@7chat/validation";
import {
  ConnectionQuality,
  ConnectionState,
  DisconnectReason,
  Room,
  RoomEvent,
  Track,
  type Participant,
} from "livekit-client";
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";
import { voiceCaptureSettings, type VoiceQualityPreset } from "@/lib/voice-quality";

const HEARTBEAT_MS = 15_000;

export type VoiceTarget =
  | { kind: "channel"; channelId: string; title: string }
  | { kind: "dm" | "group"; conversationId: string; title: string };

export type VoiceStatus = "idle" | "connecting" | "connected" | "reconnecting" | "disconnected";

export interface VoicePeer {
  identity: string;
  name: string;
  local: boolean;
  speaking: boolean;
  microphone: boolean;
  camera: boolean;
  screen: boolean;
  videoTrack?: Track;
  screenTrack?: Track;
  audioTrack?: Track;
}

interface VoiceContextValue {
  target: VoiceTarget | null;
  status: VoiceStatus;
  quality: ConnectionQuality | null;
  lastError: string | null;
  microphone: boolean;
  deafened: boolean;
  camera: boolean;
  screen: boolean;
  preset: VoiceQualityPreset;
  peers: VoicePeer[];
  roomName: string | null;
  join: (target: VoiceTarget) => Promise<void>;
  leave: () => Promise<void>;
  reconnect: () => Promise<void>;
  setMicrophone: (on: boolean) => Promise<void>;
  setDeafened: (on: boolean) => Promise<void>;
  setCamera: (on: boolean) => Promise<void>;
  setScreen: (on: boolean) => Promise<void>;
  setPreset: (preset: VoiceQualityPreset) => Promise<void>;
}

const VoiceContext = createContext<VoiceContextValue | null>(null);

export function useVoice(): VoiceContextValue {
  const value = useContext(VoiceContext);
  if (!value) throw new Error("Voice controls are only available inside the workspace");
  return value;
}

export function VoiceProvider({ children }: { children: ReactNode }) {
  const [target, setTarget] = useState<VoiceTarget | null>(null);
  const [status, setStatus] = useState<VoiceStatus>("idle");
  const [quality, setQuality] = useState<ConnectionQuality | null>(null);
  const [lastError, setLastError] = useState<string | null>(null);
  const [microphone, setMicrophoneState] = useState(false);
  const [deafened, setDeafenedState] = useState(false);
  const [camera, setCameraState] = useState(false);
  const [screen, setScreenState] = useState(false);
  const [preset, setPresetState] = useState<VoiceQualityPreset>("medium");
  const [peers, setPeers] = useState<VoicePeer[]>([]);
  const [roomName, setRoomName] = useState<string | null>(null);

  const roomRef = useRef<Room | null>(null);
  const targetRef = useRef<VoiceTarget | null>(null);
  const leavingRef = useRef(false);
  const busyRef = useRef(false);
  const heartbeatRef = useRef<number | null>(null);
  const deafenedRef = useRef(false);
  const microphoneRef = useRef(false);
  const cameraRef = useRef(false);
  const screenRef = useRef(false);
  const presetRef = useRef<VoiceQualityPreset>("medium");
  const micBeforeDeafen = useRef(true);

  function rememberTarget(next: VoiceTarget | null) {
    targetRef.current = next;
    setTarget(next);
  }

  function stopHeartbeat() {
    if (heartbeatRef.current !== null) {
      window.clearInterval(heartbeatRef.current);
      heartbeatRef.current = null;
    }
  }

  function refresh() {
    const room = roomRef.current;
    if (!room) {
      setPeers([]);
      return;
    }
    const people: Participant[] = [room.localParticipant, ...room.remoteParticipants.values()];
    setPeers(people.map(peerFrom));
  }

  function applyDeafen(room: Room) {
    const volume = deafenedRef.current ? 0 : 1;
    for (const participant of room.remoteParticipants.values()) participant.setVolume(volume);
  }

  async function report(input: VoiceStateInput) {
    const current = targetRef.current;
    if (!current) return;
    if (current.kind === "channel") await api.voiceState(current.channelId, input);
    else await api.callState(current.conversationId, input);
  }

  function startHeartbeat() {
    stopHeartbeat();
    heartbeatRef.current = window.setInterval(() => {
      const current = targetRef.current;
      const room = roomRef.current;
      if (!current || !room || room.state !== ConnectionState.Connected) return;
      const beat = current.kind === "channel" ? api.voiceHeartbeat(current.channelId) : api.callHeartbeat(current.conversationId);
      void beat.catch((error: unknown) => {
        setLastError(error instanceof Error ? error.message : "The voice check-in failed");
      });
    }, HEARTBEAT_MS);
  }

  function wire(room: Room) {
    const bump = () => {
      applyDeafen(room);
      refresh();
    };
    room.on(RoomEvent.Connected, () => {
      setStatus("connected");
      setQuality(room.localParticipant.connectionQuality);
      bump();
    });
    room.on(RoomEvent.Reconnecting, () => {
      setStatus("reconnecting");
      bump();
    });
    room.on(RoomEvent.SignalReconnecting, () => {
      setStatus("reconnecting");
    });
    room.on(RoomEvent.Reconnected, () => {
      setStatus("connected");
      setQuality(room.localParticipant.connectionQuality);
      bump();
    });
    room.on(RoomEvent.Disconnected, (reason) => {
      stopHeartbeat();
      if (leavingRef.current) return;
      setStatus("disconnected");
      setQuality(null);
      setLastError(reasonText(reason));
      refresh();
    });
    room.on(RoomEvent.ConnectionQualityChanged, (next, participant) => {
      if (participant.identity === room.localParticipant.identity) setQuality(next);
    });
    room.on(RoomEvent.MediaDevicesError, (error) => {
      setLastError(error.message);
    });
    room.on(RoomEvent.ActiveSpeakersChanged, bump);
    room.on(RoomEvent.TrackSubscribed, bump);
    room.on(RoomEvent.TrackUnsubscribed, bump);
    room.on(RoomEvent.LocalTrackPublished, bump);
    room.on(RoomEvent.LocalTrackUnpublished, bump);
    room.on(RoomEvent.TrackMuted, bump);
    room.on(RoomEvent.TrackUnmuted, bump);
    room.on(RoomEvent.ParticipantConnected, bump);
    room.on(RoomEvent.ParticipantDisconnected, bump);
  }

  async function releaseRoom() {
    stopHeartbeat();
    const room = roomRef.current;
    roomRef.current = null;
    if (!room) return;
    leavingRef.current = true;
    try {
      await room.disconnect();
    } finally {
      leavingRef.current = false;
    }
  }

  async function leaveServer(current: VoiceTarget) {
    if (current.kind === "channel") await api.voiceLeave(current.channelId);
    else await api.callLeave(current.conversationId);
  }

  async function join(next: VoiceTarget) {
    if (busyRef.current) return;
    busyRef.current = true;
    setLastError(null);
    setStatus("connecting");
    setQuality(null);
    const previous = targetRef.current;
    try {
      if (roomRef.current) await releaseRoom();
      if (previous && !sameTarget(previous, next)) await leaveServer(previous);
      rememberTarget(next);
      const issued = next.kind === "channel" ? await api.voiceToken(next.channelId) : await api.callToken(next.conversationId);
      const room = new Room({ adaptiveStream: false, dynacast: false });
      roomRef.current = room;
      setRoomName(issued.room);
      wire(room);
      await room.connect(issued.url, issued.token);
      applyDeafen(room);
      setQuality(room.localParticipant.connectionQuality);
      try {
        await room.localParticipant.setMicrophoneEnabled(true);
        microphoneRef.current = true;
        setMicrophoneState(true);
        await report({ microphone: true, deafened: false, camera: false, screen: false });
      } catch (error) {
        microphoneRef.current = false;
        setMicrophoneState(false);
        setLastError(error instanceof Error ? error.message : "Microphone could not start");
        await report({ microphone: false, deafened: false, camera: false, screen: false });
      }
      deafenedRef.current = false;
      setDeafenedState(false);
      cameraRef.current = false;
      setCameraState(false);
      screenRef.current = false;
      setScreenState(false);
      setStatus(room.state === ConnectionState.Connected ? "connected" : "connecting");
      refresh();
      startHeartbeat();
    } catch (error) {
      setLastError(error instanceof Error ? error.message : "Could not join the room");
      setStatus("disconnected");
      setQuality(null);
      const failed = targetRef.current;
      await releaseRoom();
      if (failed) {
        try {
          await leaveServer(failed);
        } catch {
          // The join error is the one the panel should keep.
        }
      }
      setPeers([]);
    } finally {
      busyRef.current = false;
    }
  }

  async function leave() {
    const current = targetRef.current;
    await releaseRoom();
    rememberTarget(null);
    setRoomName(null);
    setPeers([]);
    setStatus("idle");
    setQuality(null);
    microphoneRef.current = false;
    setMicrophoneState(false);
    deafenedRef.current = false;
    setDeafenedState(false);
    cameraRef.current = false;
    setCameraState(false);
    screenRef.current = false;
    setScreenState(false);
    if (!current) return;
    try {
      await leaveServer(current);
    } catch (error) {
      setLastError(error instanceof Error ? error.message : "The server did not record the leave");
    }
  }

  async function setMicrophone(on: boolean) {
    const room = roomRef.current;
    if (!room || room.state !== ConnectionState.Connected) {
      setLastError("Join the room before changing the microphone.");
      return;
    }
    try {
      await room.localParticipant.setMicrophoneEnabled(on);
      microphoneRef.current = on;
      setMicrophoneState(on);
      if (on) {
        deafenedRef.current = false;
        setDeafenedState(false);
        applyDeafen(room);
      }
      await report({ microphone: on, deafened: on ? false : deafenedRef.current });
      refresh();
    } catch (error) {
      setLastError(error instanceof Error ? error.message : "Microphone could not change");
    }
  }

  async function setDeafened(on: boolean) {
    const room = roomRef.current;
    if (!room || room.state !== ConnectionState.Connected) {
      setLastError("Join the room before changing deafen.");
      return;
    }
    try {
      if (on) micBeforeDeafen.current = microphoneRef.current;
      deafenedRef.current = on;
      setDeafenedState(on);
      applyDeafen(room);
      const mic = on ? false : micBeforeDeafen.current;
      await room.localParticipant.setMicrophoneEnabled(mic);
      microphoneRef.current = mic;
      setMicrophoneState(mic);
      await report({ deafened: on, microphone: mic });
      refresh();
    } catch (error) {
      setLastError(error instanceof Error ? error.message : "Deafen could not change");
    }
  }

  async function setCamera(on: boolean) {
    const room = roomRef.current;
    if (!room || room.state !== ConnectionState.Connected) {
      setLastError("Join the room before changing the camera.");
      return;
    }
    try {
      if (on && presetRef.current === "speech") {
        presetRef.current = "low";
        setPresetState("low");
      }
      const setting = voiceCaptureSettings[presetRef.current];
      if (on && setting.camera) {
        await publishCamera(room, setting.camera.capture, setting.camera.publish);
        cameraRef.current = true;
        setCameraState(true);
        await report({ camera: true });
      } else {
        await room.localParticipant.setCameraEnabled(false);
        cameraRef.current = false;
        setCameraState(false);
        await report({ camera: false });
      }
      refresh();
    } catch (error) {
      cameraRef.current = room.localParticipant.isCameraEnabled;
      setCameraState(room.localParticipant.isCameraEnabled);
      setLastError(error instanceof Error ? error.message : "Camera could not change");
    }
  }

  async function setScreen(on: boolean) {
    const room = roomRef.current;
    if (!room || room.state !== ConnectionState.Connected) {
      setLastError("Join the room before sharing a screen.");
      return;
    }
    const setting = voiceCaptureSettings[presetRef.current];
    try {
      if (on) {
        const existing = room.localParticipant.getTrackPublication(Track.Source.ScreenShare);
        if (existing?.track) await room.localParticipant.unpublishTrack(existing.track);
        await room.localParticipant.setScreenShareEnabled(true, setting.screen.capture, setting.screen.publish);
      } else {
        await room.localParticipant.setScreenShareEnabled(false);
      }
      const enabled = room.localParticipant.isScreenShareEnabled;
      screenRef.current = enabled;
      setScreenState(enabled);
      await report({ screen: enabled });
      refresh();
    } catch (error) {
      const enabled = room.localParticipant.isScreenShareEnabled;
      screenRef.current = enabled;
      setScreenState(enabled);
      setLastError(error instanceof Error ? error.message : "Screen share could not change");
    }
  }

  async function setPreset(next: VoiceQualityPreset) {
    presetRef.current = next;
    setPresetState(next);
    const room = roomRef.current;
    if (!room || room.state !== ConnectionState.Connected) return;
    const setting = voiceCaptureSettings[next];
    try {
      if (cameraRef.current && setting.camera) {
        await publishCamera(room, setting.camera.capture, setting.camera.publish);
      }
      if (screenRef.current) {
        const existing = room.localParticipant.getTrackPublication(Track.Source.ScreenShare);
        if (existing?.track) await room.localParticipant.unpublishTrack(existing.track);
        await room.localParticipant.setScreenShareEnabled(true, setting.screen.capture, setting.screen.publish);
      }
      refresh();
    } catch (error) {
      setLastError(error instanceof Error ? error.message : "The quality preset could not be applied");
    }
  }

  useEffect(() => {
    const onHide = () => {
      const current = targetRef.current;
      if (!current) return;
      const path =
        current.kind === "channel"
          ? `/api/v1/channels/${current.channelId}/voice/leave`
          : `/api/v1/conversations/${current.conversationId}/call/leave`;
      void fetch(path, { method: "POST", credentials: "include", keepalive: true });
    };
    window.addEventListener("pagehide", onHide);
    return () => {
      window.removeEventListener("pagehide", onHide);
      stopHeartbeat();
      const room = roomRef.current;
      roomRef.current = null;
      if (room) void room.disconnect();
    };
  }, []);

  const value: VoiceContextValue = {
    target,
    status,
    quality,
    lastError,
    microphone,
    deafened,
    camera,
    screen,
    preset,
    peers,
    roomName,
    join,
    leave,
    reconnect: async () => {
      if (targetRef.current) await join(targetRef.current);
    },
    setMicrophone,
    setDeafened,
    setCamera,
    setScreen,
    setPreset,
  };

  return (
    <VoiceContext.Provider value={value}>
      {children}
      <div className="hidden" aria-hidden="true">
        {peers
          .filter((peer) => !peer.local && peer.audioTrack)
          .map((peer) => (
            <AttachedAudio key={peer.identity} track={peer.audioTrack!} volume={deafened ? 0 : 1} />
          ))}
      </div>
    </VoiceContext.Provider>
  );
}

export function ActiveCallBar() {
  const voice = useVoice();
  const [diagnostics, setDiagnostics] = useState(false);
  if (!voice.target || voice.status === "idle") return null;
  const setting = voiceCaptureSettings[voice.preset];
  const connected = voice.status === "connected";
  return (
    <div className="border-b bg-surface px-3 py-2">
      <p className="text-sm">
        <span className="font-medium">{voice.target.title}</span>
        <span className="ml-2 text-muted">{statusLabel(voice.status)}</span>
        <span className="ml-2 text-muted">Quality {qualityLabel(voice.quality)}</span>
      </p>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <Button type="button" size="sm" variant={voice.microphone ? "secondary" : "danger"} disabled={!connected} onClick={() => void voice.setMicrophone(!voice.microphone)}>
          {voice.microphone ? "Mute mic" : "Unmute mic"}
        </Button>
        <Button type="button" size="sm" variant={voice.deafened ? "danger" : "secondary"} disabled={!connected} onClick={() => void voice.setDeafened(!voice.deafened)}>
          {voice.deafened ? "Undeafen" : "Deafen"}
        </Button>
        <Button type="button" size="sm" variant={voice.camera ? "secondary" : "ghost"} disabled={!connected} onClick={() => void voice.setCamera(!voice.camera)}>
          {voice.camera ? "Stop camera" : "Start camera"}
        </Button>
        <Button type="button" size="sm" variant={voice.screen ? "secondary" : "ghost"} disabled={!connected} onClick={() => void voice.setScreen(!voice.screen)}>
          {voice.screen ? "Stop sharing" : "Share screen"}
        </Button>
        <label className="flex items-center gap-2 text-xs text-muted">
          Quality
          <select
            aria-label="Capture quality"
            className="h-9 rounded-md border bg-background px-2 text-sm text-foreground"
            value={voice.preset}
            onChange={(event) => void voice.setPreset(event.target.value as VoiceQualityPreset)}
          >
            {Object.values(voiceCaptureSettings).map((item) => (
              <option key={item.id} value={item.id}>
                {item.label}
              </option>
            ))}
          </select>
        </label>
        {voice.status === "disconnected" ? (
          <Button type="button" size="sm" onClick={() => void voice.reconnect()}>
            Reconnect
          </Button>
        ) : null}
        <Button type="button" size="sm" variant="ghost" onClick={() => setDiagnostics((open) => !open)}>
          {diagnostics ? "Hide diagnostics" : "Diagnostics"}
        </Button>
        <Button type="button" size="sm" variant="danger" onClick={() => void voice.leave()}>
          Leave
        </Button>
      </div>
      <p className="mt-1 text-xs text-muted">{setting.detail} Adaptive bitrate is off.</p>
      {voice.lastError ? <p className="mt-1 text-xs text-danger">{voice.lastError}</p> : null}
      {diagnostics ? (
        <dl className="mt-2 grid gap-1 text-xs sm:grid-cols-2">
          <Diagnostic term="Connection" value={statusLabel(voice.status)} />
          <Diagnostic term="Connection quality" value={qualityLabel(voice.quality)} />
          <Diagnostic term="Last error" value={voice.lastError ?? "None"} />
          <Diagnostic term="Room" value={voice.roomName ?? "None"} />
          <Diagnostic term="Media peers" value={String(voice.peers.length)} />
          <Diagnostic term="Capture preset" value={`${setting.label}. ${setting.detail}`} />
        </dl>
      ) : null}
    </div>
  );
}

export function CallMedia({ empty }: { empty: string }) {
  const voice = useVoice();
  const shares = voice.peers.filter((peer) => peer.screen);
  const cameras = voice.peers.filter((peer) => peer.camera && peer.videoTrack);
  return (
    <div className="space-y-3">
      {shares.length > 0 ? (
        <div className="space-y-2">
          {shares.map((peer) => (
            <figure key={`screen-${peer.identity}`} className="overflow-hidden rounded-md border">
              {peer.screenTrack ? <AttachedVideo track={peer.screenTrack} /> : null}
              <figcaption className="px-3 py-2 text-sm">
                {peer.name} is sharing their screen
                {peer.screenTrack ? "" : ". The track is not on this client yet."}
              </figcaption>
            </figure>
          ))}
        </div>
      ) : null}
      {voice.peers.length === 0 ? <p className="text-sm text-muted">{empty}</p> : null}
      <ul className="grid gap-2 sm:grid-cols-2">
        {voice.peers.map((peer) => (
          <li key={peer.identity} className={`rounded-md border p-3 ${peer.speaking ? "outline outline-2 outline-accent" : ""}`}>
            {cameras.some((item) => item.identity === peer.identity && peer.videoTrack) && peer.videoTrack ? (
              <div className="mb-2 aspect-video overflow-hidden rounded-md">
                <AttachedVideo track={peer.videoTrack} muted={peer.local} />
              </div>
            ) : null}
            <p className="text-sm font-medium">
              {peer.name}
              {peer.local ? <span className="ml-1 text-xs text-muted">you</span> : null}
            </p>
            <p className="text-xs text-muted">
              {peer.speaking ? "Speaking" : "Quiet"}
              {peer.microphone ? "" : " · mic off"}
              {peer.camera ? " · camera" : ""}
              {peer.screen ? " · sharing" : ""}
            </p>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Diagnostic({ term, value }: { term: string; value: string }) {
  return (
    <div>
      <dt className="text-muted">{term}</dt>
      <dd className="text-foreground">{value}</dd>
    </div>
  );
}

function AttachedVideo({ track, muted = false }: { track: Track; muted?: boolean }) {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    track.attach(element);
    return () => {
      track.detach(element);
    };
  }, [track]);
  return <video ref={ref} autoPlay playsInline muted={muted} className="aspect-video w-full bg-black object-contain" />;
}

function AttachedAudio({ track, volume }: { track: Track; volume: number }) {
  const ref = useRef<HTMLAudioElement>(null);
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    track.attach(element);
    return () => {
      track.detach(element);
    };
  }, [track]);
  useEffect(() => {
    if (ref.current) ref.current.volume = volume;
  }, [volume, track]);
  return <audio ref={ref} autoPlay />;
}

async function publishCamera(
  room: Room,
  capture: { resolution?: { width: number; height: number; frameRate?: number } },
  publish: Parameters<Room["localParticipant"]["setCameraEnabled"]>[2],
) {
  const existing = room.localParticipant.getTrackPublication(Track.Source.Camera);
  if (existing?.track) await room.localParticipant.unpublishTrack(existing.track);
  await room.localParticipant.setCameraEnabled(true, capture, publish);
}

function peerFrom(participant: Participant): VoicePeer {
  const camera = participant.getTrackPublication(Track.Source.Camera);
  const screen = participant.getTrackPublication(Track.Source.ScreenShare);
  const mic = participant.getTrackPublication(Track.Source.Microphone);
  return {
    identity: participant.identity,
    name: participant.name || participant.identity,
    local: participant.isLocal,
    speaking: participant.isSpeaking,
    microphone: participant.isMicrophoneEnabled,
    camera: participant.isCameraEnabled,
    screen: participant.isScreenShareEnabled,
    videoTrack: camera?.track,
    screenTrack: screen?.track,
    audioTrack: participant.isLocal ? undefined : mic?.track,
  };
}

function sameTarget(left: VoiceTarget, right: VoiceTarget): boolean {
  if (left.kind === "channel" || right.kind === "channel") {
    return left.kind === "channel" && right.kind === "channel" && left.channelId === right.channelId;
  }
  return left.conversationId === right.conversationId;
}

function reasonText(reason: DisconnectReason | undefined): string {
  if (reason === undefined) return "Disconnected from the room";
  const label = DisconnectReason[reason];
  if (typeof label === "string") return `Disconnected (${label})`;
  return `Disconnected (${String(reason)})`;
}

function statusLabel(status: VoiceStatus): string {
  if (status === "connecting") return "Connecting";
  if (status === "connected") return "Connected";
  if (status === "reconnecting") return "Reconnecting";
  if (status === "disconnected") return "Disconnected";
  return "Not in a room";
}

function qualityLabel(quality: ConnectionQuality | null): string {
  if (!quality || quality === ConnectionQuality.Unknown) return "Not reported";
  if (quality === ConnectionQuality.Excellent) return "Excellent";
  if (quality === ConnectionQuality.Good) return "Good";
  if (quality === ConnectionQuality.Poor) return "Poor";
  if (quality === ConnectionQuality.Lost) return "Lost";
  return "Not reported";
}
