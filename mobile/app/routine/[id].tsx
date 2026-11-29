import { Ionicons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';

import { AppText, Button, Card, ScreenContainer } from '../../src/components/ui';
import { api } from '../../src/services/apiClient';
import { Radii, Spacing, Typography, useTheme } from '../../src/theme';
import type { Routine } from '../../src/types/api';

const WEEKDAYS = [
  { id: 1, label: 'M' },
  { id: 2, label: 'T' },
  { id: 3, label: 'W' },
  { id: 4, label: 'T' },
  { id: 5, label: 'F' },
  { id: 6, label: 'S' },
  { id: 7, label: 'S' },
];

export default function RoutineDetailEditScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { theme } = useTheme();

  const [routine, setRoutine] = useState<Routine | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<'morning' | 'evening' | 'custom'>('morning');
  const [description, setDescription] = useState('');
  const [selectedDays, setSelectedDays] = useState<number[]>([1, 2, 3, 4, 5, 6, 7]);
  const [isActive, setIsActive] = useState(true);

  useEffect(() => {
    let active = true;
    const fetchRoutine = async () => {
      if (!id) return;
      try {
        setLoading(true);
        const data = await api.getRoutine(id);
        if (active) {
          setRoutine(data);
          setTitle(data.title);
          setCategory(data.category);
          setDescription(data.description || '');
          setSelectedDays(data.scheduled_days);
          setIsActive(data.is_active);
        }
      } catch {
        // fallback
      } finally {
        if (active) setLoading(false);
      }
    };
    void fetchRoutine();
    return () => {
      active = false;
    };
  }, [id]);

  const toggleDay = (day: number) => {
    setSelectedDays((prev) =>
      prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day].sort()
    );
  };

  const handleUpdate = async () => {
    if (!id || !title.trim()) return;
    try {
      setSaving(true);
      await api.updateRoutine(id, {
        title: title.trim(),
        category,
        description: description.trim() || undefined,
        scheduled_days: selectedDays,
        is_active: isActive,
      });
      router.back();
    } catch (err: any) {
      Alert.alert('Update Failed', err.message || 'Please try again.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = () => {
    if (!id) return;
    Alert.alert(
      'Delete Routine',
      'Are you sure you want to remove this routine? Routine logs will be removed.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            try {
              setDeleting(true);
              await api.deleteRoutine(id);
              router.back();
            } catch (err: any) {
              Alert.alert('Delete Failed', err.message);
            } finally {
              setDeleting(false);
            }
          },
        },
      ]
    );
  };

  if (loading) {
    return (
      <ScreenContainer mode="themed">
        <View style={styles.centerBox}>
          <ActivityIndicator size="large" color={theme.colors.accent} />
          <AppText variant="caption" tone="secondary">
            Loading routine...
          </AppText>
        </View>
      </ScreenContainer>
    );
  }

  if (!routine) {
    return (
      <ScreenContainer mode="themed">
        <View style={styles.centerBox}>
          <AppText variant="h3">Routine Not Found</AppText>
          <Button label="Back" variant="secondary" onPress={() => router.back()} />
        </View>
      </ScreenContainer>
    );
  }

  return (
    <ScreenContainer mode="themed" padded={false}>
      <View style={styles.header}>
        <Pressable onPress={() => router.back()} hitSlop={12} style={styles.iconBtn}>
          <Ionicons name="arrow-back" size={22} color={theme.colors.textPrimary} />
        </Pressable>
        <AppText variant="h3">Edit Routine</AppText>
        <Pressable
          onPress={handleDelete}
          disabled={deleting}
          hitSlop={12}
          style={styles.iconBtn}
          accessibilityRole="button"
          accessibilityLabel="Delete routine"
        >
          <Ionicons name="trash-outline" size={20} color={theme.colors.error} />
        </Pressable>
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        {/* Active Toggle Switch */}
        <Pressable
          onPress={() => setIsActive((prev) => !prev)}
          style={[
            styles.activeBanner,
            {
              backgroundColor: isActive ? theme.colors.accentSoft : theme.colors.surfaceMuted,
              borderColor: isActive ? theme.colors.accent : theme.colors.border,
            },
          ]}
        >
          <View style={styles.activeTextGroup}>
            <AppText variant="title">
              {isActive ? 'Routine Active' : 'Routine Paused'}
            </AppText>
            <AppText variant="micro" tone="secondary">
              {isActive ? 'Included in your daily reminders and consistency streak.' : 'Paused; no notifications will be scheduled.'}
            </AppText>
          </View>
          <Ionicons
            name={isActive ? 'toggle' : 'toggle-outline'}
            size={32}
            color={isActive ? theme.colors.accent : theme.colors.textMuted}
          />
        </Pressable>

        {/* Title Input */}
        <View style={styles.inputGroup}>
          <AppText variant="caption" tone="secondary">
            Routine Name
          </AppText>
          <TextInput
            value={title}
            onChangeText={setTitle}
            style={[
              styles.textInput,
              {
                backgroundColor: theme.colors.surface,
                borderColor: theme.colors.border,
                color: theme.colors.textPrimary,
              },
            ]}
          />
        </View>

        {/* Associated Products in this routine */}
        {routine.items.length > 0 ? (
          <Card elevated style={styles.card}>
            <AppText variant="title">Associated Products ({routine.items.length})</AppText>
            {routine.items.map((item) => (
              <View key={item.id} style={styles.itemRow}>
                <Ionicons name="checkmark-circle" size={18} color={theme.colors.accent} />
                <View style={styles.itemTextWrap}>
                  <AppText variant="body" style={{ fontWeight: '600' }}>
                    {item.product_title || item.custom_item_name || 'Wellness Item'}
                  </AppText>
                  {item.dosage ? (
                    <AppText variant="micro" tone="secondary">
                      Dosage: {item.dosage}
                    </AppText>
                  ) : null}
                </View>
              </View>
            ))}
          </Card>
        ) : null}

        {/* Scheduled Frequency */}
        <Card elevated style={styles.card}>
          <AppText variant="title">Active Days</AppText>
          <View style={styles.daysRow}>
            {WEEKDAYS.map((d) => {
              const selected = selectedDays.includes(d.id);
              return (
                <Pressable
                  key={d.id}
                  onPress={() => toggleDay(d.id)}
                  style={[
                    styles.dayCircle,
                    {
                      backgroundColor: selected ? theme.colors.textPrimary : theme.colors.surfaceMuted,
                      borderColor: selected ? theme.colors.textPrimary : theme.colors.border,
                    },
                  ]}
                >
                  <AppText
                    variant="caption"
                    style={{
                      color: selected ? theme.colors.surface : theme.colors.textPrimary,
                      fontWeight: '600',
                    }}
                  >
                    {d.label}
                  </AppText>
                </Pressable>
              );
            })}
          </View>
        </Card>

        {/* Notes */}
        <View style={styles.inputGroup}>
          <AppText variant="caption" tone="secondary">
            Personal Notes
          </AppText>
          <TextInput
            value={description}
            onChangeText={setDescription}
            multiline
            numberOfLines={3}
            style={[
              styles.textInput,
              styles.textArea,
              {
                backgroundColor: theme.colors.surface,
                borderColor: theme.colors.border,
                color: theme.colors.textPrimary,
              },
            ]}
          />
        </View>

        <Button
          label="Save Changes"
          onPress={() => void handleUpdate()}
          loading={saving}
          style={{ marginTop: Spacing.sm }}
        />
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
  iconBtn: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scrollContent: {
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md,
    gap: Spacing.md,
    paddingBottom: 60,
  },
  activeBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: Spacing.md,
    borderRadius: Radii.lg,
    borderWidth: 1,
  },
  activeTextGroup: {
    flex: 1,
    gap: 2,
    paddingRight: Spacing.sm,
  },
  inputGroup: {
    gap: Spacing.xs,
  },
  textInput: {
    borderWidth: 1,
    borderRadius: Radii.md,
    paddingHorizontal: Spacing.md,
    height: 48,
    fontSize: Typography.sizes.body,
  },
  textArea: {
    height: 80,
    paddingTop: Spacing.sm,
    textAlignVertical: 'top',
  },
  card: {
    gap: Spacing.sm,
  },
  itemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    paddingVertical: 4,
  },
  itemTextWrap: {
    flex: 1,
  },
  daysRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingTop: Spacing.xs,
  },
  dayCircle: {
    width: 38,
    height: 38,
    borderRadius: Radii.pill,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  centerBox: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.md,
  },
});
