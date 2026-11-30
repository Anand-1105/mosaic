import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Platform,
  StyleSheet,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { AppText, Button, Card } from '../components/ui';
import { Radii, Spacing, useTheme } from '../theme';

export interface WebCameraModalProps {
  visible: boolean;
  onClose: () => void;
  onCapture: (captured: { uri: string; base64: string }) => void;
  panelLabel?: string;
}

export const WebCameraModal: React.FC<WebCameraModalProps> = ({
  visible,
  onClose,
  onCapture,
  panelLabel,
}) => {
  const { theme } = useTheme();
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const [streamReady, setStreamReady] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [previewUri, setPreviewUri] = useState<string | null>(null);
  const [previewBase64, setPreviewBase64] = useState<string | null>(null);

  const stopTracks = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => {
        try {
          track.stop();
        } catch {}
      });
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setStreamReady(false);
  };

  const startCamera = async () => {
    if (Platform.OS !== 'web' || typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setErrorMessage('Browser MediaDevices API is not supported in this environment.');
      return;
    }

    setErrorMessage(null);
    setStreamReady(false);
    setPreviewUri(null);
    setPreviewBase64(null);

    try {
      const constraints: MediaStreamConstraints = {
        video: {
          width: { ideal: 1280 },
          height: { ideal: 720 },
          facingMode: 'environment', // prefer back camera if available, fallback to web cam
        },
        audio: false,
      };

      const stream = await navigator.mediaDevices.getUserMedia(constraints);
      streamRef.current = stream;

      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        videoRef.current.play().catch(() => {});
        setStreamReady(true);
      }
    } catch (err: any) {
      let msg = 'Could not access camera.';
      if (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError') {
        msg = 'Camera permission was denied. Please allow camera permissions in your browser address bar.';
      } else if (err.name === 'NotFoundError' || err.name === 'DevicesNotFoundError') {
        msg = 'No video camera found on your computer or device.';
      } else if (err.name === 'NotReadableError' || err.name === 'TrackStartError') {
        msg = 'Camera is currently in use by another application.';
      }
      setErrorMessage(msg);
    }
  };

  useEffect(() => {
    if (visible && Platform.OS === 'web') {
      void startCamera();
    } else {
      stopTracks();
      setPreviewUri(null);
      setPreviewBase64(null);
      setErrorMessage(null);
    }
    return () => {
      stopTracks();
    };
  }, [visible]);

  const handleCaptureFrame = () => {
    if (!videoRef.current || !streamReady) return;
    const video = videoRef.current;
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth || 1280;
    canvas.height = video.videoHeight || 720;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.88);
    const base64Data = dataUrl.split(',')[1] || '';

    setPreviewUri(dataUrl);
    setPreviewBase64(base64Data);
    stopTracks();
  };

  const handleRetake = () => {
    setPreviewUri(null);
    setPreviewBase64(null);
    void startCamera();
  };

  const handleConfirm = () => {
    if (previewUri && previewBase64) {
      onCapture({ uri: previewUri, base64: previewBase64 });
      handleClose();
    }
  };

  const handleClose = () => {
    stopTracks();
    setPreviewUri(null);
    setPreviewBase64(null);
    setErrorMessage(null);
    onClose();
  };

  if (!visible) return null;

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={handleClose}>
      <View style={styles.modalBackdrop}>
        <Card style={styles.cameraCard} elevated>
          {/* Header */}
          <View style={styles.headerRow}>
            <View>
              <AppText variant="h3">Webcam Label Capture</AppText>
              <AppText variant="micro" tone="secondary">
                {panelLabel ? `Target: ${panelLabel}` : 'Align product label clearly within frame'}
              </AppText>
            </View>
            <TouchableOpacity onPress={handleClose} style={styles.closeBtn} accessibilityLabel="Close camera">
              <Ionicons name="close" size={22} color={theme.colors.textPrimary} />
            </TouchableOpacity>
          </View>

          {/* Viewport Area */}
          <View style={styles.viewport}>
            {errorMessage ? (
              <View style={styles.errorBox}>
                <Ionicons name="videocam-off-outline" size={42} color={theme.colors.error} />
                <AppText variant="title" style={{ textAlign: 'center', marginTop: Spacing.sm }}>
                  Camera Unavailable
                </AppText>
                <AppText variant="body" tone="secondary" style={{ textAlign: 'center', marginTop: 4 }}>
                  {errorMessage}
                </AppText>
                <View style={{ width: 140, marginTop: Spacing.md }}>
                  <Button label="Try Again" variant="secondary" onPress={() => void startCamera()} />
                </View>
              </View>
            ) : previewUri ? (
              <View style={styles.previewContainer}>
                {Platform.OS === 'web' && (
                  <img
                    src={previewUri}
                    alt="Captured label"
                    style={{
                      width: '100%',
                      height: '100%',
                      objectFit: 'cover',
                      borderRadius: 12,
                    }}
                  />
                )}
                <View style={styles.capturedBadge}>
                  <Ionicons name="checkmark-circle" size={16} color="#4CAF50" />
                  <AppText variant="micro" style={{ color: '#FFFFFF', fontWeight: '700' }}>
                    FRAME CAPTURED
                  </AppText>
                </View>
              </View>
            ) : (
              <View style={styles.videoWrapper}>
                {Platform.OS === 'web' && (
                  <video
                    ref={(el) => {
                      videoRef.current = el;
                    }}
                    autoPlay
                    playsInline
                    muted
                    style={{
                      width: '100%',
                      height: '100%',
                      objectFit: 'cover',
                      borderRadius: 12,
                    }}
                  />
                )}
                {!streamReady && (
                  <View style={styles.loaderOverlay}>
                    <ActivityIndicator size="large" color={theme.colors.accent} />
                    <AppText variant="caption" tone="secondary" style={{ marginTop: Spacing.xs }}>
                      Activating live camera...
                    </AppText>
                  </View>
                )}
                {/* Visual alignment reticle */}
                {streamReady && (
                  <View style={styles.reticleOverlay} pointerEvents="none">
                    <View style={[styles.reticleBox, { borderColor: theme.colors.accent }]} />
                    <AppText variant="micro" style={styles.reticleText}>
                      ALIGN INGREDIENT LIST HERE
                    </AppText>
                  </View>
                )}
              </View>
            )}
          </View>

          {/* Action Controls */}
          <View style={styles.controlsRow}>
            {previewUri ? (
              <>
                <View style={{ flex: 1 }}>
                  <Button label="Retake Photo" variant="secondary" onPress={handleRetake} />
                </View>
                <View style={{ flex: 1 }}>
                  <Button label="Use This Photo" variant="primary" onPress={handleConfirm} />
                </View>
              </>
            ) : (
              <>
                <View style={{ width: 120 }}>
                  <Button label="Cancel" variant="ghost" onPress={handleClose} />
                </View>
                <View style={{ flex: 1 }}>
                  <Button
                    label="Capture Photo"
                    variant="primary"
                    disabled={!streamReady || !!errorMessage}
                    onPress={handleCaptureFrame}
                  />
                </View>
              </>
            )}
          </View>
        </Card>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.78)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: Spacing.md,
  },
  cameraCard: {
    width: '100%',
    maxWidth: 580,
    borderRadius: 20,
    padding: Spacing.lg,
    gap: Spacing.md,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  closeBtn: {
    padding: Spacing.xs,
  },
  viewport: {
    width: '100%',
    height: 340,
    backgroundColor: '#000000',
    borderRadius: 14,
    overflow: 'hidden',
    position: 'relative',
    justifyContent: 'center',
    alignItems: 'center',
  },
  videoWrapper: {
    width: '100%',
    height: '100%',
    position: 'relative',
  },
  previewContainer: {
    width: '100%',
    height: '100%',
    position: 'relative',
  },
  loaderOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: '#111111',
    justifyContent: 'center',
    alignItems: 'center',
  },
  reticleOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    justifyContent: 'center',
    alignItems: 'center',
  },
  reticleBox: {
    width: '75%',
    height: '60%',
    borderWidth: 2,
    borderStyle: 'dashed',
    borderRadius: 8,
    opacity: 0.85,
  },
  reticleText: {
    position: 'absolute',
    bottom: 24,
    color: '#FFFFFF',
    backgroundColor: 'rgba(0, 0, 0, 0.6)',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 10,
    fontWeight: '700',
    letterSpacing: 0.5,
  },
  capturedBadge: {
    position: 'absolute',
    top: 12,
    left: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(0, 0, 0, 0.75)',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 12,
  },
  errorBox: {
    padding: Spacing.lg,
    justifyContent: 'center',
    alignItems: 'center',
  },
  controlsRow: {
    flexDirection: 'row',
    gap: Spacing.md,
    alignItems: 'center',
    marginTop: Spacing.xs,
  },
});
