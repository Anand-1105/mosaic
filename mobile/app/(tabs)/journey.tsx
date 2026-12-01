import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Dimensions,
  FlatList,
  Image,
  Modal,
  Platform,
  RefreshControl,
  ScrollView,
  StyleSheet,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { router } from 'expo-router';

import { MilestoneCelebrationModal } from '../../src/components/celebration/MilestoneCelebrationModal';
import { Mosi } from '../../src/components/mosi';
import { AppText, Button, Card, Chip, ScreenContainer } from '../../src/components/ui';
import { api } from '../../src/services/apiClient';
import { Spacing } from '../../src/theme';
import type { MilestoneBadge, ProgressPhoto, StreakSummary } from '../../src/types/api';
import { API_CONFIG } from '../../src/services/apiConfig';

const { width } = Dimensions.get('window');
const PHOTO_SIZE = (width - Spacing.lg * 2 - Spacing.sm * 2) / 3;

const CATEGORIES = [
  { id: 'all', label: 'All Photos' },
  { id: 'skin', label: 'Skin' },
  { id: 'hair', label: 'Hair' },
  { id: 'wellness', label: 'Wellness' },
  { id: 'overall', label: 'Overall' },
];

function ProgressThumbnail({
  photo,
  onPress,
  resolveUrl,
}: {
  photo: ProgressPhoto;
  onPress: () => void;
  resolveUrl: (url?: string) => string;
}) {
  const [hasError, setHasError] = useState(false);
  const resolved = resolveUrl(photo.secure_url);

  return (
    <TouchableOpacity
      style={styles.photoThumbWrapper}
      onPress={onPress}
      activeOpacity={0.8}
    >
      {!hasError && resolved ? (
        <Image
          source={{ uri: resolved }}
          style={styles.photoThumb}
          resizeMode="cover"
          onError={() => setHasError(true)}
        />
      ) : (
        <View style={styles.photoFallback}>
          <AppText variant="caption" tone="secondary" style={{ textAlign: 'center', fontSize: 11 }}>
            Image Unavailable
          </AppText>
        </View>
      )}
      <View style={styles.photoCategoryBadge}>
        <AppText variant="caption" style={styles.photoCategoryText}>
          {photo.category}
        </AppText>
      </View>
    </TouchableOpacity>
  );
}

export default function JourneyTabScreen() {
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [photos, setPhotos] = useState<ProgressPhoto[]>([]);
  const [streakSummary, setStreakSummary] = useState<StreakSummary | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const [isUploading, setIsUploading] = useState<boolean>(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Selected photo for detail view
  const [activePhoto, setActivePhoto] = useState<ProgressPhoto | null>(null);
  const [photoToDelete, setPhotoToDelete] = useState<ProgressPhoto | null>(null);
  const [isDeleting, setIsDeleting] = useState<boolean>(false);

  // Upload modal state
  const [uploadModalVisible, setUploadModalVisible] = useState<boolean>(false);
  const [pendingImageUri, setPendingImageUri] = useState<string | null>(null);
  const [photoCaption, setPhotoCaption] = useState<string>('');
  const [photoNotes, setPhotoNotes] = useState<string>('');
  const [photoCategory, setPhotoCategory] = useState<'skin' | 'hair' | 'wellness' | 'overall'>('skin');
  const [uploadError, setUploadError] = useState<string | null>(null);

  // Mosi 10-day celebration
  const [celebrationVisible, setCelebrationVisible] = useState<boolean>(false);
  const [celebrationTitle, setCelebrationTitle] = useState<string>('10-Day Momentum');

  const loadData = useCallback(async () => {
    try {
      setLoadError(null);
      const [photoRes, streakRes] = await Promise.all([
        api.getProgressPhotos(selectedCategory === 'all' ? undefined : selectedCategory),
        api.getStreakSummary(),
      ]);
      setPhotos(photoRes.items || []);
      setStreakSummary(streakRes);

      // Check if 10-day milestone unlocked
      const checkRes = await api.checkMilestones();
      if (checkRes.trigger_mosi_celebration) {
        setCelebrationTitle('10-Day Momentum');
        setCelebrationVisible(true);
      }
    } catch (err: any) {
      setLoadError(err?.message || 'Could not reach private gallery server.');
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }, [selectedCategory]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const onRefresh = () => {
    setIsRefreshing(true);
    loadData();
  };

  const handlePickImage = async () => {
    try {
      const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) {
        Alert.alert(
          'Permission Required',
          'Media library permission is required to select progress photos.'
        );
        return;
      }

      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        allowsEditing: true,
        aspect: [4, 5],
        quality: 0.8,
      });

      if (!result.canceled && result.assets?.[0]?.uri) {
        setUploadError(null);
        setPendingImageUri(result.assets[0].uri);
        setUploadModalVisible(true);
      }
    } catch (err: any) {
      Alert.alert('Error', err?.message || 'Could not pick photo');
    }
  };

  const resolvePhotoUrl = (rawUrl?: string): string => {
    if (!rawUrl) return '';
    if (rawUrl.startsWith('http://') || rawUrl.startsWith('https://')) {
      return rawUrl;
    }
    // Relative API route (e.g. /api/v1/gallery/media/...) -> prefix backend host
    const origin = API_CONFIG.baseUrl.replace(/\/api\/v1\/?$/, '');
    return `${origin}${rawUrl.startsWith('/') ? '' : '/'}${rawUrl}`;
  };

  const handleConfirmUpload = async () => {
    if (!pendingImageUri || isUploading) return;
    setUploadError(null);
    setIsUploading(true);
    try {
      const formData = new FormData();

      if (Platform.OS === 'web') {
        // On web, fetch the blob from the object/data URL so browser FormData serializes a real File/Blob
        const blobRes = await fetch(pendingImageUri);
        const blob = await blobRes.blob();
        const blobExt =
          blob.type === 'image/png' ? 'png' : blob.type === 'image/webp' ? 'webp' : 'jpg';
        const isSyntheticUri =
          pendingImageUri.startsWith('data:') || pendingImageUri.startsWith('blob:');
        const rawTail = isSyntheticUri ? '' : pendingImageUri.split('/').pop() || '';
        const filename =
          rawTail && /\.(jpe?g|png|webp)$/i.test(rawTail)
            ? rawTail
            : `progress_${Date.now()}.${blobExt}`;
        formData.append('file', blob, filename);
      } else {
        const filename = pendingImageUri.split('/').pop() || 'progress.jpg';
        const match = /\.(\w+)$/.exec(filename);
        const ext = match ? match[1].toLowerCase() : 'jpg';
        const mimeType =
          ext === 'png' ? 'image/png' : ext === 'webp' ? 'image/webp' : 'image/jpeg';
        // On native (iOS/Android), React Native's FormData polyfill requires an object with uri, name, and type
        formData.append('file', {
          uri: Platform.OS === 'ios' ? pendingImageUri.replace('file://', '') : pendingImageUri,
          name: filename,
          type: mimeType,
        } as any);
      }

      formData.append('category', photoCategory);
      if (photoCaption.trim()) formData.append('caption', photoCaption.trim());
      if (photoNotes.trim()) formData.append('notes', photoNotes.trim());

      await api.uploadProgressPhoto(formData);
      setUploadModalVisible(false);
      setPendingImageUri(null);
      setPhotoCaption('');
      setPhotoNotes('');
      await loadData();
    } catch (err: any) {
      const msg = err?.message || 'Could not save photo to private gallery';
      setUploadError(msg);
      Alert.alert('Upload Failed', msg);
    } finally {
      setIsUploading(false);
    }
  };

  const handleDeletePhoto = (photo: ProgressPhoto) => {
    // Open custom in-app confirmation dialog
    setPhotoToDelete(photo);
  };

  const confirmDeletePhoto = async () => {
    if (!photoToDelete || isDeleting) return;
    const targetId = photoToDelete.id;
    setIsDeleting(true);

    // Optimistic UI update: remove photo from state immediately
    setPhotos((prev) => prev.filter((p) => p.id !== targetId));
    setActivePhoto(null);
    setPhotoToDelete(null);

    try {
      await api.deleteProgressPhoto(targetId);
      await loadData();
    } catch (err: any) {
      // Rollback on failure
      await loadData();
      Alert.alert('Error', err?.message || 'Could not delete photo');
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <ScreenContainer mode="themed" padded={false}>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        refreshControl={<RefreshControl refreshing={isRefreshing} onRefresh={onRefresh} />}
      >
        {/* Header with Mosi */}
        <View style={styles.headerRow}>
          <View style={styles.headerTextCol}>
            <AppText variant="h2">My Journey</AppText>
            <AppText variant="title" tone="secondary">
              Consistency, milestones & private visual progress
            </AppText>
          </View>
          <Mosi state="encouraging" size="md" variant="themed" />
        </View>

        {loadError ? (
          <Card elevated style={{ marginBottom: Spacing.md, gap: Spacing.xs }}>
            <AppText variant="caption" tone="secondary">
              {loadError}
            </AppText>
            <View style={{ flexDirection: 'row', gap: Spacing.sm }}>
              <View style={{ flex: 1 }}>
                <Button label="Retry" variant="secondary" onPress={onRefresh} />
              </View>
              {/sign in|session|token|authentication/i.test(loadError) ? (
                <View style={{ flex: 1 }}>
                  <Button
                    label="Sign In"
                    variant="primary"
                    onPress={() => router.push('/(onboarding)/auth' as never)}
                  />
                </View>
              ) : null}
            </View>
          </Card>
        ) : null}

        {/* Streaks & Consistency Card */}
        <Card style={styles.streakCard} elevated>
          <View style={styles.streakStatsRow}>
            <View style={styles.streakStat}>
              <AppText variant="caption" tone="secondary">
                CURRENT STREAK
              </AppText>
              <AppText variant="h1" tone="accent">
                {streakSummary?.current_streak ?? 0}
                <AppText variant="title"> days</AppText>
              </AppText>
            </View>

            <View style={styles.statDivider} />

            <View style={styles.streakStat}>
              <AppText variant="caption" tone="secondary">
                LONGEST STREAK
              </AppText>
              <AppText variant="h1">
                {streakSummary?.longest_streak ?? 0}
                <AppText variant="title"> days</AppText>
              </AppText>
            </View>
          </View>

          {/* Milestones Progress Grid */}
          <View style={styles.milestonesSection}>
            <AppText variant="caption" tone="secondary" style={styles.milestonesTitle}>
              WELLNESS MILESTONES
            </AppText>
            <View style={styles.badgesRow}>
              {(streakSummary?.milestones || []).map((m: MilestoneBadge) => (
                <View
                  key={m.key}
                  style={[
                    styles.milestoneBadge,
                    m.unlocked ? styles.badgeUnlocked : styles.badgeLocked,
                  ]}
                >
                  <AppText
                    variant="caption"
                    tone={m.unlocked ? 'accent' : 'secondary'}
                    style={{ fontWeight: '700' }}
                  >
                    {m.target_days}D
                  </AppText>
                  <AppText
                    variant="caption"
                    tone={m.unlocked ? 'primary' : 'secondary'}
                    numberOfLines={1}
                    style={styles.badgeLabel}
                  >
                    {m.title.split(' ')[0]}
                  </AppText>
                </View>
              ))}
            </View>
          </View>
        </Card>

        {/* Private Progress Gallery Section */}
        <View style={styles.galleryHeader}>
          <View style={{ flex: 1, paddingRight: Spacing.sm }}>
            <AppText variant="h3">Private Progress Gallery</AppText>
            <AppText variant="caption" tone="secondary">
              Stored privately in Cloudinary. Only visible to you.
            </AppText>
          </View>
          <View style={{ width: 120 }}>
            <Button
              label="+ Add Photo"
              variant="primary"
              onPress={handlePickImage}
            />
          </View>
        </View>

        {/* Category Filters */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.categoriesRow}
        >
          {CATEGORIES.map((cat) => (
            <Chip
              key={cat.id}
              label={cat.label}
              selected={selectedCategory === cat.id}
              onPress={() => setSelectedCategory(cat.id)}
            />
          ))}
        </ScrollView>

        {/* Gallery Grid or Empty State */}
        {isLoading ? (
          <View style={styles.centered}>
            <ActivityIndicator size="large" />
          </View>
        ) : photos.length === 0 ? (
          <Card style={styles.emptyCard} elevated>
            <Mosi state="idle" size="md" variant="themed" />
            <AppText variant="title" style={{ textAlign: 'center' }}>
              No progress photos yet
            </AppText>
            <AppText variant="body" tone="secondary" style={{ textAlign: 'center' }}>
              Snap a private photo to track your skin, hair, or overall wellness evolution over time.
            </AppText>
            <Button
              label="Take First Photo"
              variant="secondary"
              onPress={handlePickImage}
            />
          </Card>
        ) : (
          <View style={styles.photoGrid}>
            {photos.map((photo) => (
              <ProgressThumbnail
                key={photo.id}
                photo={photo}
                onPress={() => setActivePhoto(photo)}
                resolveUrl={resolvePhotoUrl}
              />
            ))}
          </View>
        )}
      </ScrollView>

      {/* Photo Detail Modal */}
      {activePhoto && (
        <Modal
          visible={true}
          transparent
          animationType="fade"
          onRequestClose={() => setActivePhoto(null)}
        >
          <View style={styles.detailOverlay}>
            <View style={styles.detailCard}>
              <Image source={{ uri: resolvePhotoUrl(activePhoto.secure_url) }} style={styles.detailImage} resizeMode="contain" />
              <View style={styles.detailInfo}>
                <View style={styles.detailRow}>
                  <AppText variant="title">{activePhoto.caption || 'Progress Photo'}</AppText>
                  <AppText variant="caption" tone="accent" style={{ textTransform: 'uppercase' }}>
                    {activePhoto.category}
                  </AppText>
                </View>
                <AppText variant="caption" tone="secondary">
                  Taken on {new Date(activePhoto.taken_at).toLocaleDateString()}
                </AppText>
                {activePhoto.notes ? (
                  <AppText variant="body" style={styles.detailNotes}>
                    {activePhoto.notes}
                  </AppText>
                ) : null}

                <View style={styles.detailActions}>
                  <View style={{ width: 120 }}>
                    <Button
                      label="Delete Photo"
                      variant="secondary"
                      onPress={() => handleDeletePhoto(activePhoto)}
                    />
                  </View>
                  <View style={{ width: 100 }}>
                    <Button
                      label="Close"
                      variant="primary"
                      onPress={() => setActivePhoto(null)}
                    />
                  </View>
                </View>
              </View>
            </View>
          </View>
        </Modal>
      )}

      {/* Custom Delete Confirmation Modal */}
      {photoToDelete && (
        <Modal
          visible={true}
          transparent
          animationType="fade"
          onRequestClose={() => (!isDeleting ? setPhotoToDelete(null) : undefined)}
        >
          <View style={styles.detailOverlay}>
            <Card style={styles.confirmDeleteCard} elevated>
              <AppText variant="h3">Delete Progress Photo?</AppText>
              <AppText variant="body" tone="secondary">
                Are you sure you want to permanently delete this photo? This will remove it from both your private gallery and storage.
              </AppText>
              <View style={styles.confirmDeleteActions}>
                <View style={{ width: 110 }}>
                  <Button
                    label="Cancel"
                    variant="ghost"
                    disabled={isDeleting}
                    onPress={() => setPhotoToDelete(null)}
                  />
                </View>
                <View style={{ width: 120 }}>
                  <Button
                    label="Delete"
                    variant="primary"
                    loading={isDeleting}
                    onPress={() => void confirmDeletePhoto()}
                  />
                </View>
              </View>
            </Card>
          </View>
        </Modal>
      )}

      {/* Photo Upload Form Modal */}
      <Modal
        visible={uploadModalVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setUploadModalVisible(false)}
      >
        <View style={styles.detailOverlay}>
          <Card style={styles.uploadCard} elevated>
            <AppText variant="h3">Save Progress Photo</AppText>
            {pendingImageUri && (
              <Image source={{ uri: pendingImageUri }} style={styles.previewImage} />
            )}

            <View style={styles.formRow}>
              <AppText variant="caption" tone="secondary">
                CATEGORY
              </AppText>
              <View style={styles.formCategories}>
                {(['skin', 'hair', 'wellness', 'overall'] as const).map((cat) => (
                  <Chip
                    key={cat}
                    label={cat}
                    selected={photoCategory === cat}
                    onPress={() => setPhotoCategory(cat)}
                  />
                ))}
              </View>
            </View>

            <View style={styles.formRow}>
              <AppText variant="caption" tone="secondary">
                CAPTION (OPTIONAL)
              </AppText>
              <TextInput
                style={styles.textInput}
                placeholder="e.g. Day 10 Morning Glow"
                value={photoCaption}
                onChangeText={setPhotoCaption}
                maxLength={100}
              />
            </View>

            <View style={styles.formRow}>
              <AppText variant="caption" tone="secondary">
                PROGRESS NOTES (OPTIONAL)
              </AppText>
              <TextInput
                style={[styles.textInput, { height: 60 }]}
                placeholder="Texture, sensation, product observations..."
                value={photoNotes}
                onChangeText={setPhotoNotes}
                multiline
                maxLength={300}
              />
            </View>

            {uploadError ? (
              <View style={{ gap: Spacing.xs }}>
                <AppText variant="caption" style={{ color: '#DC2626' }}>
                  {uploadError}
                </AppText>
                {/sign in|session|token/i.test(uploadError) ? (
                  <Button
                    label="Sign In to Save Photo"
                    variant="secondary"
                    onPress={() => {
                      setUploadModalVisible(false);
                      router.push('/(onboarding)/auth' as never);
                    }}
                  />
                ) : null}
              </View>
            ) : null}

            <View style={styles.uploadActions}>
              <View style={{ width: 110 }}>
                <Button
                  label="Cancel"
                  variant="secondary"
                  onPress={() => setUploadModalVisible(false)}
                  disabled={isUploading}
                />
              </View>
              <View style={{ width: 140 }}>
                <Button
                  label={isUploading ? 'Uploading...' : 'Save Privately'}
                  variant="primary"
                  onPress={handleConfirmUpload}
                  disabled={isUploading}
                />
              </View>
            </View>
          </Card>
        </View>
      </Modal>

      {/* 10-Day Milestone Celebration Modal */}
      <MilestoneCelebrationModal
        visible={celebrationVisible}
        onDismiss={() => setCelebrationVisible(false)}
        milestoneTitle={celebrationTitle}
        streakDays={10}
      />
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  scrollContent: {
    padding: Spacing.md,
    gap: Spacing.lg,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  headerTextCol: {
    flex: 1,
    gap: 4,
  },
  streakCard: {
    padding: Spacing.md,
    borderRadius: 20,
    gap: Spacing.md,
  },
  streakStatsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
  },
  streakStat: {
    alignItems: 'center',
    gap: 4,
  },
  statDivider: {
    width: 1,
    height: 40,
    backgroundColor: 'rgba(128, 128, 128, 0.2)',
  },
  milestonesSection: {
    gap: Spacing.xs,
  },
  milestonesTitle: {
    fontWeight: '700',
    letterSpacing: 0.8,
  },
  badgesRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  milestoneBadge: {
    paddingVertical: 8,
    paddingHorizontal: 8,
    borderRadius: 12,
    alignItems: 'center',
    minWidth: 54,
    gap: 2,
  },
  badgeUnlocked: {
    backgroundColor: 'rgba(239, 161, 110, 0.18)',
    borderWidth: 1,
    borderColor: 'rgba(239, 161, 110, 0.5)',
  },
  badgeLocked: {
    backgroundColor: 'rgba(128, 128, 128, 0.08)',
  },
  badgeLabel: {
    fontSize: 10,
  },
  galleryHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  categoriesRow: {
    gap: Spacing.xs,
  },
  photoGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.sm,
  },
  photoThumbWrapper: {
    width: Platform.OS === 'web' ? 180 : PHOTO_SIZE,
    height: Platform.OS === 'web' ? 225 : PHOTO_SIZE * 1.25,
    borderRadius: 12,
    overflow: 'hidden',
    position: 'relative',
    backgroundColor: 'rgba(128, 128, 128, 0.1)',
  },
  photoThumb: {
    width: '100%',
    height: '100%',
  },
  photoFallback: {
    width: '100%',
    height: '100%',
    justifyContent: 'center',
    alignItems: 'center',
    padding: Spacing.xs,
    backgroundColor: 'rgba(128, 128, 128, 0.15)',
  },
  photoCategoryBadge: {
    position: 'absolute',
    bottom: 6,
    left: 6,
    backgroundColor: 'rgba(0, 0, 0, 0.6)',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  photoCategoryText: {
    color: '#FFF',
    fontSize: 9,
    textTransform: 'uppercase',
  },
  centered: {
    padding: Spacing.xl,
    alignItems: 'center',
  },
  emptyCard: {
    alignItems: 'center',
    padding: Spacing.xl,
    gap: Spacing.sm,
    borderRadius: 16,
  },
  detailOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.8)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: Spacing.md,
  },
  detailCard: {
    width: '100%',
    maxWidth: 420,
    backgroundColor: '#1E1E1E',
    borderRadius: 20,
    overflow: 'hidden',
  },
  detailImage: {
    width: '100%',
    height: 320,
    backgroundColor: '#000',
  },
  detailInfo: {
    padding: Spacing.md,
    gap: Spacing.xs,
  },
  detailRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  detailNotes: {
    marginTop: Spacing.xs,
    fontStyle: 'italic',
  },
  detailActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: Spacing.sm,
    marginTop: Spacing.md,
  },
  uploadCard: {
    width: '100%',
    maxWidth: 420,
    borderRadius: 20,
    padding: Spacing.lg,
    gap: Spacing.md,
  },
  previewImage: {
    width: '100%',
    height: 180,
    borderRadius: 12,
  },
  formRow: {
    gap: 6,
  },
  formCategories: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  textInput: {
    backgroundColor: 'rgba(128, 128, 128, 0.1)',
    borderRadius: 10,
    padding: Spacing.sm,
    color: '#FFF',
  },
  uploadActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: Spacing.sm,
    marginTop: Spacing.xs,
  },
  confirmDeleteCard: {
    width: '100%',
    maxWidth: 380,
    borderRadius: 20,
    padding: Spacing.lg,
    gap: Spacing.md,
    backgroundColor: '#1E1E1E',
  },
  confirmDeleteActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: Spacing.sm,
    marginTop: Spacing.sm,
  },
});
