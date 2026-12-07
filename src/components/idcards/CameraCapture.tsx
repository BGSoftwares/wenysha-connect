import { useCallback, useEffect, useRef, useState } from "react";
import { Camera, ImagePlus, RefreshCw, SwitchCamera } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { fileToCardPhoto, PHOTO_ASPECT, toCardPhoto } from "@/lib/idPhoto";

interface CameraCaptureProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  learnerName: string;
  /** Receives a card-shaped JPEG ready to upload. */
  onPhoto: (photo: Blob) => Promise<void> | void;
}

type Facing = "user" | "environment";
const DEVICE_KEY = "ablegodcollege_id_camera";

function rememberedDevice(): string {
  try { return window.localStorage.getItem(DEVICE_KEY) ?? ""; } catch { return ""; }
}
function rememberDevice(id: string) {
  try { if (id) window.localStorage.setItem(DEVICE_KEY, id); else window.localStorage.removeItem(DEVICE_KEY); } catch { /* private mode: the choice just is not remembered */ }
}

function cameraMessage(error: unknown): string {
  const name = (error as { name?: string } | null)?.name;
  if (name === "NotAllowedError" || name === "SecurityError") return "The camera is blocked. Allow camera access for this site in your browser settings, or choose a photo instead.";
  if (name === "NotFoundError" || name === "OverconstrainedError") return "No camera was found on this device. Choose a photo instead.";
  if (name === "NotReadableError") return "The camera is being used by another app. Close it and try again, or choose a photo instead.";
  return "The camera could not be started. Choose a photo instead.";
}

/** Opens the device camera, shows the learner inside the card's photo shape, and hands back the cropped photo. */
const CameraCapture = ({ open, onOpenChange, learnerName, onPhoto }: CameraCaptureProps) => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const [facing, setFacing] = useState<Facing>("user");
  const [deviceId, setDeviceId] = useState<string>(rememberedDevice);
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [shot, setShot] = useState<{ blob: Blob; url: string } | null>(null);
  const [saving, setSaving] = useState(false);

  const stop = useCallback(() => {
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    setReady(false);
  }, []);

  const listCameras = useCallback(async () => {
    try {
      const all = await navigator.mediaDevices.enumerateDevices();
      setDevices(all.filter((device) => device.kind === "videoinput"));
    } catch {
      setDevices([]);
    }
  }, []);

  const start = useCallback(async (mode: Facing, wantedDevice: string) => {
    stop();
    setError(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setError("This browser cannot open the camera here (it needs a secure https page). Choose a photo instead.");
      return;
    }
    try {
      const size = { width: { ideal: 1280 }, height: { ideal: 1280 } };
      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: wantedDevice ? { deviceId: { exact: wantedDevice }, ...size } : { facingMode: mode, ...size },
          audio: false,
        });
      } catch (cause) {
        // A remembered camera that has been unplugged: fall back to the default camera instead of failing.
        if (!wantedDevice || (cause as { name?: string })?.name !== "OverconstrainedError" && (cause as { name?: string })?.name !== "NotFoundError") throw cause;
        setDeviceId("");
        rememberDevice("");
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: mode, ...size }, audio: false });
      }
      const video = videoRef.current;
      if (!video) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      streamRef.current = stream;
      video.srcObject = stream;
      await video.play().catch(() => undefined);
      setReady(true);
      // Device names are only available once the camera has been allowed.
      void listCameras();
    } catch (cause) {
      setError(cameraMessage(cause));
    }
  }, [stop, listCameras]);

  useEffect(() => {
    if (!open) {
      stop();
      return;
    }
    setShot(null);
    // The dialog's video element mounts after `open` flips, so wait a frame before attaching the stream.
    const timer = window.setTimeout(() => void start(facing, deviceId), 50);
    return () => {
      window.clearTimeout(timer);
      stop();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, facing, deviceId]);

  // Plugging in or removing a USB webcam updates the list while the dialog is open.
  useEffect(() => {
    if (!open || !navigator.mediaDevices?.addEventListener) return;
    const refresh = () => void listCameras();
    navigator.mediaDevices.addEventListener("devicechange", refresh);
    return () => navigator.mediaDevices.removeEventListener("devicechange", refresh);
  }, [open, listCameras]);

  useEffect(() => () => { if (shot) URL.revokeObjectURL(shot.url); }, [shot]);

  const capture = async () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth) return;
    try {
      const blob = await toCardPhoto(video);
      setShot({ blob, url: URL.createObjectURL(blob) });
      stop();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The photo could not be taken.");
    }
  };

  const chooseFile = async (file: File | undefined) => {
    if (!file) return;
    try {
      const blob = await fileToCardPhoto(file);
      stop();
      setShot({ blob, url: URL.createObjectURL(blob) });
      setError(null);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "That photo could not be read.");
    }
  };

  const retake = () => {
    setShot(null);
    // The video element is mounted again after the photo preview goes away.
    window.setTimeout(() => void start(facing, deviceId), 50);
  };

  const pickDevice = (id: string) => {
    setDeviceId(id);
    rememberDevice(id);
  };

  const save = async () => {
    if (!shot) return;
    setSaving(true);
    try {
      await onPhoto(shot.blob);
      onOpenChange(false);
    } catch {
      // The caller has already told the person what went wrong; keep the photo so they can try saving again.
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(next) => { if (!saving) onOpenChange(next); }}>
      <DialogContent className="w-[calc(100vw-1rem)] max-w-sm">
        <DialogHeader>
          <DialogTitle>Photo for {learnerName}</DialogTitle>
          <DialogDescription>Ask the learner to face the camera with their head and shoulders inside the frame.</DialogDescription>
        </DialogHeader>

        <div className="relative mx-auto w-full max-w-[16rem] overflow-hidden rounded-xl border border-border bg-muted" style={{ aspectRatio: String(PHOTO_ASPECT) }}>
          {shot ? (
            <img src={shot.url} alt={`Photo of ${learnerName}`} className="h-full w-full object-cover" />
          ) : (
            <video
              ref={videoRef}
              playsInline
              muted
              className={`h-full w-full object-cover ${facing === "user" || deviceId ? "-scale-x-100" : ""}`}
              style={{ objectPosition: "50% 35%" }}
            />
          )}
          {!shot && !ready && !error && <p className="absolute inset-0 flex items-center justify-center p-4 text-center text-sm text-muted-foreground">Starting the camera…</p>}
        </div>

        {!shot && devices.length > 1 && (
          <label className="flex flex-col gap-1 text-sm">
            <span className="font-medium">Camera</span>
            <select
              value={devices.some((device) => device.deviceId === deviceId) ? deviceId : ""}
              onChange={(event) => pickDevice(event.target.value)}
              className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
            >
              <option value="">Automatic (built-in camera)</option>
              {devices.map((device, index) => (
                <option key={device.deviceId || index} value={device.deviceId}>{device.label || `Camera ${index + 1}`}</option>
              ))}
            </select>
          </label>
        )}

        {error && <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">{error}</p>}

        <input ref={fileRef} type="file" accept="image/*" capture="user" className="sr-only" onChange={(event) => { void chooseFile(event.target.files?.[0]); event.target.value = ""; }} />

        <div className="flex flex-col gap-2">
          {shot ? (
            <div className="flex flex-col-reverse gap-2 sm:flex-row">
              <Button type="button" variant="outline" className="flex-1" onClick={retake} disabled={saving}><RefreshCw className="mr-2 h-4 w-4" />Retake</Button>
              <Button type="button" className="flex-1" onClick={() => void save()} disabled={saving}>{saving ? "Saving…" : "Use this photo"}</Button>
            </div>
          ) : (
            <div className="flex gap-2">
              <Button type="button" className="flex-1" onClick={() => void capture()} disabled={!ready}><Camera className="mr-2 h-4 w-4" />Take photo</Button>
              <Button type="button" variant="outline" size="icon" aria-label="Switch camera" onClick={() => setFacing((current) => (current === "user" ? "environment" : "user"))} disabled={!ready}><SwitchCamera className="h-4 w-4" /></Button>
            </div>
          )}
          {!shot && (
            <Button type="button" variant="ghost" size="sm" onClick={() => fileRef.current?.click()}><ImagePlus className="mr-2 h-4 w-4" />Choose a photo instead</Button>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
};

export default CameraCapture;
