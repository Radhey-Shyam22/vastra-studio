import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AlertCircle, Camera, Check, RotateCcw, SwitchCamera, X } from 'lucide-react';
import type { TranslationCopy } from '../data/translations';

interface CameraCaptureModalProps {
  open: boolean;
  mode: 'person' | 'garment';
  copy: TranslationCopy;
  onClose: () => void;
  onCapture: (dataUrl: string, label: string) => void;
}

export const CameraCaptureModal: React.FC<CameraCaptureModalProps> = ({
  open,
  mode,
  copy,
  onClose,
  onCapture,
}) => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const [facingMode, setFacingMode] = useState<'user' | 'environment'>(
    mode === 'person' ? 'user' : 'environment',
  );
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [isReady, setIsReady] = useState(false);
  const [capturedUrl, setCapturedUrl] = useState<string | null>(null);

  const stopStream = useCallback(() => {
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setIsReady(false);
  }, []);

  const startCamera = useCallback(
    async (facing: 'user' | 'environment') => {
      stopStream();
      setCameraError(null);
      if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
        setCameraError(copy.cameraPermissionHint);
        return;
      }
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: facing },
            width: { ideal: 1280 },
            height: { ideal: 1600 },
          },
          audio: false,
        });
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
        }
        setIsReady(true);
      } catch {
        setCameraError(copy.cameraPermissionHint);
      }
    },
    [copy.cameraPermissionHint, stopStream],
  );

  useEffect(() => {
    if (!open) {
      stopStream();
      setCapturedUrl(null);
      setCameraError(null);
      return;
    }
    const defaultFacing = mode === 'person' ? 'user' : 'environment';
    setFacingMode(defaultFacing);
    setCapturedUrl(null);
    void startCamera(defaultFacing);
    return () => {
      stopStream();
    };
  }, [open, mode, startCamera, stopStream]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const title = mode === 'person' ? copy.cameraModalPersonTitle : copy.cameraModalGarmentTitle;
  const shouldMirror = mode === 'person' && facingMode === 'user';

  const handleFlipCamera = () => {
    const nextFacing = facingMode === 'user' ? 'environment' : 'user';
    setFacingMode(nextFacing);
    setCapturedUrl(null);
    void startCamera(nextFacing);
  };

  const handleShutter = () => {
    const video = videoRef.current;
    if (!video || !isReady) return;
    const vw = video.videoWidth || 720;
    const vh = video.videoHeight || 960;

    // Limit max edge to 1280px for fast upload & crisp quality
    const scale = Math.min(1, 1280 / Math.max(vw, vh));
    const tw = Math.round(vw * scale);
    const th = Math.round(vh * scale);

    const canvas = document.createElement('canvas');
    canvas.width = tw;
    canvas.height = th;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, tw, th);
    if (shouldMirror) {
      ctx.translate(tw, 0);
      ctx.scale(-1, 1);
    }
    ctx.drawImage(video, 0, 0, tw, th);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.92);
    stopStream();
    setCapturedUrl(dataUrl);
  };

  const handleRetake = () => {
    setCapturedUrl(null);
    void startCamera(facingMode);
  };

  const handleConfirm = () => {
    if (!capturedUrl) return;
    const stamp = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const label = mode === 'person' ? `Camera Portrait (${stamp})` : `Camera Garment (${stamp})`;
    onCapture(capturedUrl, label);
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      data-testid="camera-capture-modal"
      className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-lg bg-white border border-[#E2E5E9] rounded-2xl overflow-hidden shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-[#ECEEF1]">
          <div className="flex items-center gap-2">
            <Camera className="w-4 h-4 text-[#111315]" aria-hidden="true" />
            <h3 className="text-sm font-semibold text-[#111315]">{title}</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close camera modal"
            className="p-1.5 text-[#525866] hover:text-[#111315] rounded-lg hover:bg-[#F1F3F5] cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <div className="relative aspect-[3/4] max-h-[60vh] w-full rounded-xl overflow-hidden bg-[#111315] flex items-center justify-center">
            {capturedUrl ? (
              <img
                src={capturedUrl}
                alt={title}
                className="w-full h-full object-cover"
              />
            ) : cameraError ? (
              <div className="p-6 text-center max-w-xs space-y-3">
                <AlertCircle className="w-8 h-8 text-[#F2C6C2] mx-auto" aria-hidden="true" />
                <p className="text-xs text-white/90 leading-relaxed">{cameraError}</p>
              </div>
            ) : (
              <>
                <video
                  ref={videoRef}
                  autoPlay
                  playsInline
                  muted
                  className={`w-full h-full object-cover ${shouldMirror ? 'scale-x-[-1]' : ''}`}
                />
                {!isReady && (
                  <div className="absolute inset-0 flex items-center justify-center bg-[#111315]/80">
                    <div className="w-8 h-8 rounded-full border-2 border-white/30 border-t-white animate-spin" />
                  </div>
                )}
              </>
            )}
          </div>

          <div className="flex items-center justify-between gap-2">
            {capturedUrl ? (
              <>
                <button
                  type="button"
                  onClick={handleRetake}
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-xs font-medium text-[#111315] bg-[#F8F9FA] border border-[#D4D8DF] rounded-lg hover:bg-[#ECEEF1] transition-colors cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                  {copy.cameraRetakeBtn}
                </button>
                <button
                  type="button"
                  onClick={handleConfirm}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-xs font-semibold text-white bg-[#111315] rounded-lg hover:bg-[#272A2E] transition-colors cursor-pointer"
                >
                  <Check className="w-3.5 h-3.5" aria-hidden="true" />
                  {copy.cameraUsePhotoBtn}
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={handleFlipCamera}
                  className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 text-xs font-medium text-[#111315] bg-[#F8F9FA] border border-[#D4D8DF] rounded-lg hover:bg-[#ECEEF1] transition-colors cursor-pointer"
                >
                  <SwitchCamera className="w-3.5 h-3.5" aria-hidden="true" />
                  {copy.cameraFlipBtn}
                </button>
                <button
                  type="button"
                  onClick={handleShutter}
                  disabled={!isReady}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-xs font-semibold text-white bg-[#111315] rounded-lg hover:bg-[#272A2E] disabled:opacity-50 transition-colors cursor-pointer"
                >
                  <Camera className="w-3.5 h-3.5" aria-hidden="true" />
                  {copy.cameraCaptureBtn}
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
