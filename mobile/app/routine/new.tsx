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
import type { ProductSummary } from '../../src/types/api';

const WEEKDAYS = [
  { id: 1, label: 'M' },
  { id: 2, label: 'T' },
  { id: 3, label: 'W' },
  { id: 4, label: 'T' },
  { id: 5, label: 'F' },
  { id: 6, label: 'S' },
  { id: 7, label: 'S' },
];

export default function CreateRoutineScreen() {
  const { theme } = useTheme();
  const params = useLocalSearchParams<{
    prefillProductId?: string;
    prefillTitle?: string;
    prefillBrand?: string;
    prefillDosage?: string;
  }>();

  const [title, setTitle] = useState(params.prefillTitle ? `${params.prefillTitle} Routine` : '');
  const [category, setCategory] = useState<'morning' | 'evening' | 'custom'>('morning');
  const [description, setDescription] = useState('');
  const [scheduledTime, setScheduledTime] = useState('08:00:00');
  const [selectedDays, setSelectedDays] = useState<number[]>([1, 2, 3, 4, 5, 6, 7]);
  const [availableProducts, setAvailableProducts] = useState<ProductSummary[]>([]);
  const [selectedProductIds, setSelectedProductIds] = useState<string[]>(
    params.prefillProductId ? [params.prefillProductId] : []
  );
  const [saving, setSaving] = useState(false);
  const [loadingProducts, setLoadingProducts] = useState(true);
  const [saveError, setSaveError] = useState<string | null>(null);

  useEffect(() => {
    const loadProds = async () => {
      try {
        const list = await api.getProducts();
        setAvailableProducts(list);
      } catch {
        // fallback handles it
      } finally {
        setLoadingProducts(false);
      }
    };
    void loadProds();
  }, []);

  const toggleDay = (day: number) => {
    setSelectedDays((prev) =>
      prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day].sort()
    );
  };

  const toggleProduct = (productId: string) => {
    setSelectedProductIds((prev) =>
      prev.includes(productId) ? prev.filter((id) => id !== productId) : [...prev, productId]
    );
  };

  const handleSave = async () => {
    setSaveError(null);
    if (!title.trim()) {
      const msg = 'Please provide a descriptive title for your routine.';
      setSaveError(msg);
      Alert.alert('Routine Name Required', msg);
      return;
    }
    if (selectedDays.length === 0) {
      const msg = 'Please select at least one scheduled day.';
      setSaveError(msg);
      Alert.alert('Schedule Required', msg);
      return;
    }

    try {
      setSaving(true);
      const items = selectedProductIds.map((pId, idx) => ({
        product_id: pId,
        order_index: idx,
      }));

      await api.createRoutine({
        title: title.trim(),
        category,
        description: description.trim() || undefined,
        scheduled_time: scheduledTime,
        scheduled_days: selectedDays,
        is_active: true,
        items,
      });

      router.back();
    } catch (err: any) {
      const msg = err?.message || 'Could not save routine. Please try again.';
      setSaveError(msg);
      Alert.alert('Failed to Save Routine', msg);
    } finally {
      setSaving(false);
    }
  };

  return (
    <ScreenContainer mode="themed" padded={false}>
      {/* Header Bar */}
      <View style={styles.header}>
        <Pressable onPress={() => router.back()} hitSlop={12} style={styles.iconBtn}>
          <Ionicons name="close" size={24} color={theme.colors.textPrimary} />
        </Pressable>
        <AppText variant="h3">New Routine</AppText>
        <View style={styles.iconBtn} />
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        {/* Name input */}
        <View style={styles.inputGroup}>
          <AppText variant="caption" tone="secondary">
            Routine Name
          </AppText>
          <TextInput
            value={title}
            onChangeText={setTitle}
            placeholder="e.g. Morning Hair & Glow Ritual"
            placeholderTextColor={theme.colors.textMuted}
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

        {/* Category Pill Switcher */}
        <View style={styles.inputGroup}>
          <AppText variant="caption" tone="secondary">
            Category
          </AppText>
          <View style={styles.categoryRow}>
            {(['morning', 'evening', 'custom'] as const).map((cat) => {
              const active = category === cat;
              return (
                <Pressable
                  key={cat}
                  onPress={() => setCategory(cat)}
                  style={[
                    styles.catBtn,
                    {
                      backgroundColor: active ? theme.colors.accent : theme.colors.surface,
                      borderColor: active ? theme.colors.accent : theme.colors.border,
                    },
                  ]}
                >
                  <AppText
                    variant="caption"
                    style={{
                      color: active ? theme.colors.onAccent : theme.colors.textPrimary,
                      fontWeight: '600',
                      textTransform: 'capitalize',
                    }}
                  >
                    {cat}
                  </AppText>
                </Pressable>
              );
            })}
          </View>
        </View>

        {/* Scheduled Days */}
        <Card elevated style={styles.card}>
          <AppText variant="title">Frequency Schedule</AppText>
          <AppText variant="caption" tone="secondary">
            Select the days of the week this routine should be completed.
          </AppText>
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

        {/* Associated Products */}
        <Card elevated style={styles.card}>
          <View style={styles.cardTitleRow}>
            <AppText variant="title">Associated Products</AppText>
            <AppText variant="micro" tone="secondary">
              ({selectedProductIds.length} selected)
            </AppText>
          </View>
          <AppText variant="caption" tone="secondary">
            Connect verified catalogue products so Mosi can display exact directions and active ingredients.
          </AppText>

          {loadingProducts ? (
            <ActivityIndicator color={theme.colors.accent} />
          ) : (
            <View style={styles.productList}>
              {availableProducts.map((p) => {
                const isChecked = selectedProductIds.includes(p.id);
                return (
                  <Pressable
                    key={p.id}
                    onPress={() => toggleProduct(p.id)}
                    style={[
                      styles.productRow,
                      {
                        backgroundColor: isChecked ? theme.colors.accentSoft : theme.colors.surface,
                        borderColor: isChecked ? theme.colors.accent : theme.colors.borderSubtle,
                      },
                    ]}
                  >
                    <View style={styles.prodRowInfo}>
                      <AppText variant="body" style={{ fontWeight: '600' }}>
                        {p.title}
                      </AppText>
                      <AppText variant="micro" tone="secondary">
                        {p.brand_name} · {p.dosage_guide || 'Standard guidance'}
                      </AppText>
                    </View>
                    <Ionicons
                      name={isChecked ? 'checkmark-circle' : 'ellipse-outline'}
                      size={22}
                      color={isChecked ? theme.colors.accent : theme.colors.textMuted}
                    />
                  </Pressable>
                );
              })}
            </View>
          )}
        </Card>

        {/* Optional notes */}
        <View style={styles.inputGroup}>
          <AppText variant="caption" tone="secondary">
            Personal Notes (Optional)
          </AppText>
          <TextInput
            value={description}
            onChangeText={setDescription}
            placeholder="Add personal reminders or hydration goals..."
            placeholderTextColor={theme.colors.textMuted}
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

        {saveError ? (
          <Card style={{ gap: Spacing.xs, borderColor: theme.colors.error, borderWidth: 1 }}>
            <AppText variant="body" style={{ color: theme.colors.error }}>
              {saveError}
            </AppText>
            {/sign in|session|token/i.test(saveError) ? (
              <Button
                label="Sign In to Save"
                variant="secondary"
                onPress={() => router.push('/(onboarding)/auth' as never)}
              />
            ) : null}
          </Card>
        ) : null}

        <Button
          label="Create Routine"
          onPress={() => void handleSave()}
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
  categoryRow: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  catBtn: {
    flex: 1,
    height: 44,
    borderRadius: Radii.pill,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  card: {
    gap: Spacing.sm,
  },
  cardTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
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
  productList: {
    gap: Spacing.xs,
  },
  productRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: Spacing.sm,
    borderRadius: Radii.md,
    borderWidth: 1,
  },
  prodRowInfo: {
    flex: 1,
    gap: 2,
    paddingRight: Spacing.sm,
  },
});
