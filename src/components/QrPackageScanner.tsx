import React, { useCallback, useEffect, useRef, useState } from 'react';
import jsQR from 'jsqr';
import { Camera, CameraOff, ImageUp, Loader2, RefreshCw } from 'lucide-react';

interface QrPackageScannerProps {
  active: boolean;
  onDecoded: (rawText: string, sourceName: string) => void;
  onError?: (message: string) => void;
}

/**
 * Offline camera QR code scanner using jsQR so signed .bmn (coin recharge) and
 * .kmtf (cartela unlock) QR packages scan reliably on Windows laptops, Android
 * phones, and iOS Safari — even without internet or Chrome's BarcodeDetector.
 */
export const QrPackageScanner: React.FC<QrPackageScannerProps> = ({
  active,
  onDecoded,
  onError,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);
  const lastDecodedRef = useRef<string>('');
  const lastDecodedAtRef = useRef<number>(0);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [status, setStatus] = useState<'idle' | 'starting' | 'scanning' | 'error'>('idle');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [cameraFacing, setCameraFacing] = useState<'environment' | 'user'>('environment');

  const stopCamera = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        try {
          track.stop();
        } catch {
          // ignore
        }
      }
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, []);

  const startCamera = useCallback(async () => {
    stopCamera();
    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices ||
      typeof navigator.mediaDevices.getUserMedia !== 'function'
    ) {
      const msg = 'Camera access is not available in this browser. Upload a QR screenshot below instead.';
      setStatus('error');
      setErrorMsg(msg);
      onError?.(msg);
      return;
    }

    setStatus('starting');
    setErrorMsg(null);

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: cameraFacing },
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
        audio: false,
      });

      streamRef.current = stream;
      const video = videoRef.current;
      if (!video) {
        stopCamera();
        return;
      }
      video.srcObject = stream;
      await video.play();
      setStatus('scanning');

      const scanFrame = () => {
        const v = videoRef.current;
        const c = canvasRef.current;
        if (!v || !c || !streamRef.current) return;

        if (v.readyState >= 2 && v.videoWidth > 0 && v.videoHeight > 0) {
          const maxSide = 720;
          const scale = Math.min(1, maxSide / Math.max(v.videoWidth, v.videoHeight));
          const w = Math.max(1, Math.floor(v.videoWidth * scale));
          const h = Math.max(1, Math.floor(v.videoHeight * scale));
          if (c.width !== w || c.height !== h) {
            c.width = w;
            c.height = h;
          }
          const ctx = c.getContext('2d', { willReadFrequently: true });
          if (ctx) {
            ctx.drawImage(v, 0, 0, w, h);
            const imageData = ctx.getImageData(0, 0, w, h);
            const code = jsQR(imageData.data, w, h, { inversionAttempts: 'attemptBoth' });
            if (code && code.data && code.data.trim()) {
              const payload = code.data.trim();
              const now = Date.now();
              if (payload !== lastDecodedRef.current || now - lastDecodedAtRef.current > 2500) {
                lastDecodedRef.current = payload;
                lastDecodedAtRef.current = now;
                onDecoded(payload, 'camera-qr');
                return;
              }
            }
          }
        }
        rafRef.current = requestAnimationFrame(scanFrame);
      };

      rafRef.current = requestAnimationFrame(scanFrame);
    } catch (err) {
      const name = err instanceof Error ? err.name : '';
      const msg =
        name === 'NotAllowedError' || name === 'PermissionDeniedError'
          ? 'Camera permission was blocked. Allow camera access or upload a QR image below.'
          : name === 'NotFoundError' || name === 'DevicesNotFoundError'
            ? 'No camera found on this device. Upload a QR image below instead.'
            : 'Could not start camera. Upload a QR image below instead.';
      setStatus('error');
      setErrorMsg(msg);
      onError?.(msg);
    }
  }, [cameraFacing, onDecoded, onError, stopCamera]);

  useEffect(() => {
    if (!active) {
      stopCamera();
      setStatus('idle');
      return;
    }
    void startCamera();
    return () => {
      stopCamera();
    };
  }, [active, startCamera, stopCamera]);

  const handleImageFile = async (file: File | undefined) => {
    if (!file) return;
    setErrorMsg(null);
    const objectUrl = URL.createObjectURL(file);
    try {
      const img = new Image();
      await new Promise<void>((resolve, reject) => {
        img.onload = () => resolve();
        img.onerror = () => reject(new Error('Could not read that image.'));
        img.src = objectUrl;
      });
      const canvas = document.createElement('canvas');
      const maxDim = 1400;
      const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
      canvas.width = Math.max(1, Math.floor(img.width * scale));
      canvas.height = Math.max(1, Math.floor(img.height * scale));
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (!ctx) throw new Error('Image decoding is unavailable in this browser.');
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const code = jsQR(imageData.data, canvas.width, canvas.height, {
        inversionAttempts: 'attemptBoth',
      });
      if (!code || !code.data.trim()) {
        const msg = 'No QR code detected in that image. Try a clearer, closer picture.';
        setErrorMsg(msg);
        onError?.(msg);
        return;
      }
      onDecoded(code.data.trim(), file.name);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to read QR image.';
      setErrorMsg(msg);
      onError?.(msg);
    } finally {
      URL.revokeObjectURL(objectUrl);
    }
  };

  return (
    <div className="space-y-3">
      <div className="relative overflow-hidden rounded-2xl border border-[var(--border)] bg-slate-950 aspect-[4/3] w-full">
        <video
          ref={videoRef}
          playsInline
          muted
          autoPlay
          className="h-full w-full object-cover"
        />
        <canvas ref={canvasRef} className="hidden" />

        {/* Viewfinder corner brackets */}
        {status === 'scanning' && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
            <div className="relative h-44 w-44 sm:h-48 sm:w-48">
              <span className="absolute left-0 top-0 h-7 w-7 rounded-tl-xl border-l-4 border-t-4 border-amber-400" />
              <span className="absolute right-0 top-0 h-7 w-7 rounded-tr-xl border-r-4 border-t-4 border-amber-400" />
              <span className="absolute bottom-0 left-0 h-7 w-7 rounded-bl-xl border-b-4 border-l-4 border-amber-400" />
              <span className="absolute bottom-0 right-0 h-7 w-7 rounded-br-xl border-b-4 border-r-4 border-amber-400" />
            </div>
          </div>
        )}

        {status === 'starting' && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-slate-950/85 text-xs font-semibold text-white">
            <Loader2 className="h-6 w-6 animate-spin text-amber-400" />
            Starting camera...
          </div>
        )}

        {status === 'error' && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-slate-950/92 px-5 text-center text-xs text-slate-200">
            <CameraOff className="h-7 w-7 text-amber-400" />
            <p className="font-semibold leading-relaxed">{errorMsg}</p>
            <button
              type="button"
              onClick={() => void startCamera()}
              className="mt-1 inline-flex items-center gap-1.5 rounded-lg bg-amber-500 px-3.5 py-1.5 text-xs font-extrabold text-slate-950 hover:bg-amber-400 cursor-pointer"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Try Camera Again
            </button>
          </div>
        )}
      </div>

      <p className="text-center text-[11px] text-[var(--fg-muted)]">
        Point camera at a signed <strong className="font-mono-num">.bmn</strong> coin recharge or{' '}
        <strong className="font-mono-num">.kmtf</strong> cartela unlock QR code.
      </p>

      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => setCameraFacing((f) => (f === 'environment' ? 'user' : 'environment'))}
          className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface-raised)] px-3 text-xs font-bold hover:border-amber-500 cursor-pointer"
        >
          <Camera className="h-3.5 w-3.5 text-amber-500" />
          Switch Camera
        </button>

        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = '';
            void handleImageFile(f);
          }}
        />
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface-raised)] px-3 text-xs font-bold hover:border-amber-500 cursor-pointer"
        >
          <ImageUp className="h-3.5 w-3.5 text-emerald-500" />
          Scan QR Image
        </button>
      </div>
    </div>
  );
};
