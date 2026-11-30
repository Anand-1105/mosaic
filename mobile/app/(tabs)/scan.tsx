import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { router } from 'expo-router';
import React, { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';

import { Mosi } from '../../src/components/mosi';
import { AppText, Button, Card, ScreenContainer } from '../../src/components/ui';
import { api } from '../../src/services/apiClient';
import { Radii, Spacing, Typography, useTheme } from '../../src/theme';
import type { OcrScanResponse } from '../../src/types/chat';

export default function ScanTabScreen() {
  const { theme } = useTheme();

  const [imageUri, setImageUri] = useState<string | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [scanResult, setScanResult] = useState<OcrScanResponse | null>(null);
  const [manualText, setManualText] = useState('');
  const [isEditing, setIsEditing] = useState(false);

  const handlePickImage = async (useCamera: boolean) => {
    try {
      const permission = useCamera
        ? await ImagePicker.requestCameraPermissionsAsync()
        : await ImagePicker.requestMediaLibraryPermissionsAsync();

      if (!permission.granted) {
        Alert.alert(
          'Permission Required',
          `Please grant ${useCamera ? 'camera' : 'photo library'} permissions to capture and scan product labels.`
        );
        return;
      }

      const result = useCamera
        ? await ImagePicker.launchCameraAsync({
            mediaTypes: ['images'],
            quality: 0.85,
            base64: true,
          })
        : await ImagePicker.launchImageLibraryAsync({
            mediaTypes: ['images'],
            quality: 0.85,
            base64: true,
          });

      if (!result.canceled && result.assets && result.assets.length > 0) {
        const asset = result.assets[0];
        setImageUri(asset.uri);
        if (asset.base64) {
          void processOcr(asset.base64);
        }
      }
    } catch (err: any) {
      Alert.alert('Image Selection Error', err.message);
    }
  };

  const processOcr = async (base64Data?: string, fallbackText?: string) => {
    if (isProcessing) return;
    try {
      setIsProcessing(true);
      const res = await api.scanLabelOcr({
        image_base64: base64Data,
        manual_text: fallbackText || manualText.trim() || undefined,
      });
      setScanResult(res);
      setManualText(res.raw_text || fallbackText || manualText);
    } catch (err: any) {
      Alert.alert('OCR Processing Error', err.message || 'Could not process label. Your text has been preserved.');
    } finally {
      setIsProcessing(false);
    }
  };

  const handleManualAnalyze = () => {
    if (!manualText.trim()) return;
    void processOcr(undefined, manualText.trim());
  };

  const handleReset = () => {
    setImageUri(null);
    setScanResult(null);
    setManualText('');
    setIsEditing(false);
  };

  return (
    <ScreenContainer mode="themed" padded={false}>
      {/* Top Header */}
      <View style={styles.header}>
        <View>
          <AppText variant="caption" tone="secondary">
            Smart Label Recognition
          </AppText>
          <AppText variant="h1">Product Scanner</AppText>
        </View>
        <Mosi
          state={isProcessing ? 'scanning' : scanResult ? 'celebrating' : 'idle'}
          size="sm"
          variant="themed"
        />
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        {/* Camera / Upload Callout */}
        {!imageUri && !scanResult ? (
          <Card elevated style={styles.captureCard}>
            <View style={styles.cameraIconCircle}>
              <Ionicons name="camera-outline" size={36} color={theme.colors.accent} />
            </View>
            <AppText variant="title" style={{ textAlign: 'center' }}>
              Scan Any Product Label
            </AppText>
            <AppText variant="body" tone="secondary" style={{ textAlign: 'center' }}>
              Snap or upload a photo of your product label. Tesseract OCR will read ingredients and match against verified formulations.
            </AppText>

            <View style={styles.btnRow}>
              <Button
                label="Take Photo"
                onPress={() => void handlePickImage(true)}
                style={{ flex: 1 }}
              />
              <Button
                label="Choose from Gallery"
                variant="secondary"
                onPress={() => void handlePickImage(false)}
                style={{ flex: 1 }}
              />
            </View>

            {/* Quick Demo Buttons for Instant Evaluation */}
            <View style={styles.demoTray}>
              <AppText variant="micro" tone="muted" style={{ fontWeight: '600', letterSpacing: 0.5 }}>
                OR TRY SAMPLE LABEL TEXT:
              </AppText>
              <Pressable
                onPress={() => {
                  const sample = 'Man Matters Advanced Hair Tonic 3% Redensyl & Procapil apply 1ml daily to scalp';
                  setManualText(sample);
                  void processOcr(undefined, sample);
                }}
                style={[styles.demoPill, { borderColor: theme.colors.border }]}
              >
                <AppText variant="caption" tone="secondary">
                  Sample: Redensyl Hair Tonic Label
                </AppText>
              </Pressable>
              <Pressable
                onPress={() => {
                  const sample = 'Be Bodywise Clarifying 10% Niacinamide and 1% Zinc Serum 30ml';
                  setManualText(sample);
                  void processOcr(undefined, sample);
                }}
                style={[styles.demoPill, { borderColor: theme.colors.border }]}
              >
                <AppText variant="caption" tone="secondary">
                  Sample: Niacinamide Serum Label
                </AppText>
              </Pressable>
            </View>
          </Card>
        ) : null}

        {/* Selected Image Preview & Processing State */}
        {imageUri ? (
          <Card elevated style={styles.previewCard}>
            <Image source={{ uri: imageUri }} style={styles.previewImage} resizeMode="cover" />
            {isProcessing ? (
              <View style={styles.processingOverlay}>
                <ActivityIndicator size="large" color={theme.colors.accent} />
                <AppText variant="title" style={{ color: '#FFFFFF', marginTop: 8 }}>
                  Extracting text via Tesseract OCR...
                </AppText>
              </View>
            ) : null}
          </Card>
        ) : null}

        {/* OCR Result View */}
        {scanResult ? (
          <View style={styles.resultContainer}>
            {/* Confidence Banner */}
            <View
              style={[
                styles.confidenceBanner,
                {
                  backgroundColor: scanResult.is_catalogue_verified
                    ? theme.colors.surfaceElevated
                    : theme.colors.surfaceMuted,
                  borderColor: scanResult.is_catalogue_verified ? theme.colors.accent : theme.colors.warning,
                },
              ]}
            >
              <View style={styles.confidenceTop}>
                <Ionicons
                  name={scanResult.is_catalogue_verified ? 'checkmark-circle' : 'alert-circle'}
                  size={24}
                  color={scanResult.is_catalogue_verified ? theme.colors.accent : theme.colors.warning}
                />
                <View style={{ flex: 1 }}>
                  <AppText variant="title">
                    {scanResult.is_catalogue_verified
                      ? 'Verified Catalogue Match'
                      : 'Uncertain Catalogue Match'}
                  </AppText>
                  <AppText variant="micro" tone="secondary">
                    Match Confidence: {scanResult.confidence_score.toFixed(0)}%
                  </AppText>
                </View>
              </View>

              {scanResult.uncertainty_warning ? (
                <AppText variant="caption" tone="secondary" style={{ marginTop: 4 }}>
                  {scanResult.uncertainty_warning}
                </AppText>
              ) : null}
            </View>

            {/* Matched Product Card */}
            {scanResult.matched_product ? (
              <Card elevated style={styles.matchedCard}>
                <View style={styles.matchBadgeRow}>
                  <View style={[styles.badge, { backgroundColor: theme.colors.accentSoft }]}>
                    <AppText variant="micro" tone="primary" style={{ fontWeight: '600' }}>
                      {scanResult.matched_product.brand_name.toUpperCase()}
                    </AppText>
                  </View>
                  <AppText variant="micro" tone="accent" style={{ fontWeight: '600' }}>
                    CATALOGUE VERIFIED
                  </AppText>
                </View>

                <AppText variant="h2">{scanResult.matched_product.title}</AppText>
                <AppText variant="body" tone="secondary">
                  {scanResult.matched_product.description}
                </AppText>

                <View style={[styles.infoCallout, { backgroundColor: theme.colors.surfaceMuted }]}>
                  <AppText variant="caption" style={{ fontWeight: '600' }}>
                    Directions: {scanResult.matched_product.usage_instructions}
                  </AppText>
                  <AppText variant="micro" tone="secondary" style={{ marginTop: 4 }}>
                    Precautions: {scanResult.matched_product.precautions}
                  </AppText>
                </View>

                <Button
                  label="View Complete Formulation"
                  onPress={() => router.push(`/product/${scanResult.matched_product!.id}` as never)}
                />
              </Card>
            ) : null}

            {/* Editable Extracted Text Review */}
            <Card elevated style={styles.rawTextCard}>
              <View style={styles.rawTextHeader}>
                <AppText variant="title">Extracted Label Text</AppText>
                <Pressable onPress={() => setIsEditing((prev) => !prev)}>
                  <AppText variant="caption" tone="accent" style={{ fontWeight: '600' }}>
                    {isEditing ? 'Done Editing' : 'Edit Text'}
                  </AppText>
                </Pressable>
              </View>

              {isEditing ? (
                <TextInput
                  value={manualText}
                  onChangeText={setManualText}
                  multiline
                  style={[
                    styles.textEditor,
                    {
                      backgroundColor: theme.colors.surface,
                      borderColor: theme.colors.border,
                      color: theme.colors.textPrimary,
                    },
                  ]}
                />
              ) : (
                <AppText variant="body" tone="secondary" style={styles.rawText}>
                  {manualText || scanResult.raw_text}
                </AppText>
              )}

              {isEditing ? (
                <Button label="Re-analyze Edited Text" onPress={handleManualAnalyze} />
              ) : null}
            </Card>

            <Button label="Scan Another Product" variant="secondary" onPress={handleReset} />
          </View>
        ) : null}
      </ScrollView>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.lg,
    paddingTop: Spacing.md,
    paddingBottom: Spacing.sm,
  },
  scrollContent: {
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md,
    gap: Spacing.md,
    paddingBottom: 110,
  },
  captureCard: {
    alignItems: 'center',
    gap: Spacing.md,
    padding: Spacing.xl,
  },
  cameraIconCircle: {
    width: 72,
    height: 72,
    borderRadius: Radii.pill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FAF5EE',
  },
  btnRow: {
    flexDirection: 'row',
    gap: Spacing.sm,
    width: '100%',
  },
  demoTray: {
    width: '100%',
    gap: Spacing.xs,
    paddingTop: Spacing.sm,
    borderTopWidth: 1,
    borderTopColor: '#E2D8C8',
  },
  demoPill: {
    padding: Spacing.sm,
    borderRadius: Radii.md,
    borderWidth: 1,
  },
  previewCard: {
    overflow: 'hidden',
    height: 240,
    padding: 0,
  },
  previewImage: {
    width: '100%',
    height: '100%',
  },
  processingOverlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(0,0,0,0.65)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  resultContainer: {
    gap: Spacing.md,
  },
  confidenceBanner: {
    padding: Spacing.md,
    borderRadius: Radii.lg,
    borderWidth: 1,
  },
  confidenceTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  matchedCard: {
    gap: Spacing.sm,
  },
  matchBadgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  badge: {
    paddingHorizontal: Spacing.sm,
    paddingVertical: 2,
    borderRadius: Radii.pill,
  },
  infoCallout: {
    padding: Spacing.md,
    borderRadius: Radii.md,
  },
  rawTextCard: {
    gap: Spacing.sm,
  },
  rawTextHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  rawText: {
    fontFamily: Platform.select({ ios: 'Courier', android: 'monospace', default: 'Courier' }),
    fontSize: 13,
    lineHeight: 18,
  },
  textEditor: {
    minHeight: 120,
    borderWidth: 1,
    borderRadius: Radii.md,
    padding: Spacing.md,
    textAlignVertical: 'top',
    fontSize: 14,
  },
});
