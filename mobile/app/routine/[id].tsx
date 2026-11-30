import { Ionicons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';

import { Mosi } from '../../src/components/mosi';
import { AppText, Button, Card, ScreenContainer } from '../../src/components/ui';
import { api } from '../../src/services/apiClient';
import { Radii, Spacing, Typography, useTheme } from '../../src/theme';
import type {
  IntelligentRoutineEvaluation,
  ProductSummary,
  Routine,
  RoutineItem,
} from '../../src/types/api';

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
  const [items, setItems] = useState<RoutineItem[]>([]);
  const [evaluation, setEvaluation] = useState<IntelligentRoutineEvaluation | null>(null);
  const [loading, setLoading] = useState(true);
  const [evaluating, setEvaluating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);

  // Form Fields
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<'morning' | 'evening' | 'custom'>('morning');
  const [description, setDescription] = useState('');
  const [selectedDays, setSelectedDays] = useState<number[]>([1, 2, 3, 4, 5, 6, 7]);
  const [isActive, setIsActive] = useState(true);

  // Add Product Modal State
  const [addModalVisible, setAddModalVisible] = useState(false);
  const [availableProducts, setAvailableProducts] = useState<ProductSummary[]>([]);
  const [loadingProducts, setLoadingProducts] = useState(false);

  useEffect(() => {
    let active = true;
    const fetchRoutineData = async () => {
      if (!id) return;
      try {
        setLoading(true);
        const data = await api.getRoutine(id);
        if (active) {
          setRoutine(data);
          setItems(data.items || []);
          setTitle(data.title);
          setCategory(data.category);
          setDescription(data.description || '');
          setSelectedDays(data.scheduled_days);
          setIsActive(data.is_active);
          void runRoutineEvaluation(data.id, data.items || [], data.category);
        }
      } catch {
        // Handled in UI
      } finally {
        if (active) setLoading(false);
      }
    };
    void fetchRoutineData();
    return () => {
      active = false;
    };
  }, [id]);

  const runRoutineEvaluation = async (routineId: string, currentItems: RoutineItem[], cat: string) => {
    try {
      setEvaluating(true);
      const productIds = currentItems.map((i) => i.product_id).filter(Boolean) as string[];
      const res = await api.evaluateRoutine({
        routine_id: routineId,
        product_ids: productIds,
        category: cat,
      });
      setEvaluation(res);
    } catch {
      // Evaluation non-blocking
    } finally {
      setEvaluating(false);
    }
  };

  const toggleDay = (day: number) => {
    setSelectedDays((prev) =>
      prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day].sort()
    );
  };

  const handleMoveStep = async (index: number, direction: 'up' | 'down') => {
    if (direction === 'up' && index === 0) return;
    if (direction === 'down' && index === items.length - 1) return;

    const targetIndex = direction === 'up' ? index - 1 : index + 1;
    const nextItems = [...items];
    const [moved] = nextItems.splice(index, 1);
    nextItems.splice(targetIndex, 0, moved);

    // Re-index
    const reindexed: RoutineItem[] = nextItems.map((item, idx) => ({
      ...item,
      order_index: idx + 1,
    }));
    setItems(reindexed);

    // Persist immediately
    if (id) {
      try {
        await api.updateRoutine(id, {
          items: reindexed.map((it) => ({
            product_id: it.product_id || undefined,
            custom_item_name: it.custom_item_name || undefined,
            custom_instructions: it.custom_instructions || undefined,
            dosage: it.dosage || undefined,
            order_index: it.order_index,
          })),
        });
        void runRoutineEvaluation(id, reindexed, category);
      } catch (err: any) {
        Alert.alert('Reorder Failed', err.message || 'Could not save new sequence');
      }
    }
  };

  const handleRemoveItem = (index: number) => {
    const itemToRemove = items[index];
    const name = itemToRemove.product_title || itemToRemove.custom_item_name || 'this product';

    Alert.alert(
      'Remove Step',
      `Remove ${name} from this routine?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Remove',
          style: 'destructive',
          onPress: async () => {
            const nextItems: RoutineItem[] = items
              .filter((_, idx) => idx !== index)
              .map((it, idx) => ({ ...it, order_index: idx + 1 }));
            setItems(nextItems);

            if (id) {
              try {
                await api.updateRoutine(id, {
                  items: nextItems.map((it) => ({
                    product_id: it.product_id || undefined,
                    custom_item_name: it.custom_item_name || undefined,
                    custom_instructions: it.custom_instructions || undefined,
                    dosage: it.dosage || undefined,
                    order_index: it.order_index,
                  })),
                });
                void runRoutineEvaluation(id, nextItems, category);
              } catch (err: any) {
                Alert.alert('Update Failed', err.message);
              }
            }
          },
        },
      ]
    );
  };

  const handleOpenAddModal = async () => {
    setAddModalVisible(true);
    if (availableProducts.length === 0) {
      try {
        setLoadingProducts(true);
        const prods = await api.getProducts();
        setAvailableProducts(prods);
      } finally {
        setLoadingProducts(false);
      }
    }
  };

  const handleSelectProductToAdd = async (prod: ProductSummary) => {
    const newItem: RoutineItem = {
      id: `temp-${Date.now()}`,
      routine_id: id || '',
      product_id: prod.id,
      product_title: prod.title,
      brand_id: prod.brand_id,
      custom_item_name: undefined,
      custom_instructions: prod.frequency_recommendation || undefined,
      dosage: prod.dosage_guide || '1 application',
      order_index: items.length + 1,
    };

    const nextItems: RoutineItem[] = [...items, newItem];
    setItems(nextItems);
    setAddModalVisible(false);

    if (id) {
      try {
        await api.updateRoutine(id, {
          items: nextItems.map((it) => ({
            product_id: it.product_id || undefined,
            custom_item_name: it.custom_item_name || undefined,
            custom_instructions: it.custom_instructions || undefined,
            dosage: it.dosage || undefined,
            order_index: it.order_index,
          })),
        });
        void runRoutineEvaluation(id, nextItems, category);
      } catch (err: any) {
        Alert.alert('Add Failed', err.message);
      }
    }
  };

  const handleSaveDetails = async () => {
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
      Alert.alert('Saved', 'Routine configuration updated.');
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
      'Are you sure you want to remove this entire routine? Previous streak logs will be preserved.',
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
            Loading intelligent routine timeline...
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

  const conflictReport = evaluation?.conflict_report;
  const hasClashes = conflictReport?.has_clashes || (conflictReport?.duplicate_active_warnings?.length ?? 0) > 0;

  return (
    <ScreenContainer mode="themed" padded={false}>
      {/* Top Header */}
      <View style={styles.header}>
        <Pressable onPress={() => router.back()} hitSlop={12} style={styles.iconBtn}>
          <Ionicons name="arrow-back" size={22} color={theme.colors.textPrimary} />
        </Pressable>
        <View style={{ flex: 1, paddingHorizontal: Spacing.xs }}>
          <AppText variant="title" numberOfLines={1}>{title || 'Routine Timeline'}</AppText>
          <AppText variant="micro" tone="secondary">
            {category.toUpperCase()} RITUAL · {items.length} STEPS
          </AppText>
        </View>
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
        {/* Active Toggle Banner */}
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
              {isActive ? 'Ritual Active' : 'Ritual Paused'}
            </AppText>
            <AppText variant="micro" tone="secondary">
              {isActive
                ? 'Scheduled in your daily rhythm and notifications.'
                : 'Paused; reminders are temporarily suspended.'}
            </AppText>
          </View>
          <Ionicons
            name={isActive ? 'toggle' : 'toggle-outline'}
            size={32}
            color={isActive ? theme.colors.accent : theme.colors.textMuted}
          />
        </Pressable>

        {/* 1. MOSI ROUTINE COMPANION CARD */}
        <Card elevated style={styles.mosiCard}>
          <View style={styles.mosiRow}>
            <Mosi state={hasClashes ? 'thinking' : 'encouraging'} size="sm" variant="themed" />
            <View style={{ flex: 1, gap: 2 }}>
              <AppText variant="title" style={{ fontWeight: '700' }}>
                Mosi's Routine Guidance
              </AppText>
              <AppText variant="caption" tone="secondary">
                {evaluation?.explanation ||
                  'Your daily steps follow an evidence-backed sequencing order (cleanse -> active serum -> moisturizer).'}
              </AppText>
            </View>
          </View>

          {/* Contextual Action Buttons */}
          <View style={styles.mosiActionRow}>
            <TouchableOpacity
              onPress={() =>
                router.push({
                  pathname: '/assistant',
                  params: {
                    initialQuery: `Explain why my ${category} routine is organized in this order.`,
                  },
                } as never)
              }
              style={[styles.mosiPill, { backgroundColor: theme.colors.surfaceMuted }]}
            >
              <Ionicons name="sparkles-outline" size={13} color={theme.colors.accent} />
              <AppText variant="micro" style={{ fontWeight: '600' }}>Why this order?</AppText>
            </TouchableOpacity>

            <TouchableOpacity
              onPress={() =>
                router.push({
                  pathname: '/assistant',
                  params: {
                    initialQuery: `Can you help me simplify my ${category} routine into fewer steps?`,
                  },
                } as never)
              }
              style={[styles.mosiPill, { backgroundColor: theme.colors.surfaceMuted }]}
            >
              <Ionicons name="filter-outline" size={13} color={theme.colors.accent} />
              <AppText variant="micro" style={{ fontWeight: '600' }}>Help me simplify</AppText>
            </TouchableOpacity>
          </View>
        </Card>

        {/* 2. INGREDIENT COMPATIBILITY & FORMULATION WARNINGS */}
        {conflictReport && (conflictReport.clash_warnings.length > 0 || conflictReport.duplicate_active_warnings.length > 0 || conflictReport.synergies.length > 0) ? (
          <Card
            elevated
            style={[
              styles.card,
              {
                borderLeftWidth: 4,
                borderLeftColor: conflictReport.has_clashes
                  ? theme.colors.error
                  : conflictReport.has_duplicate_actives
                    ? '#D97706'
                    : theme.colors.accent,
              },
            ]}
          >
            <View style={styles.cardHeaderRow}>
              <Ionicons
                name={hasClashes ? 'alert-circle-outline' : 'flask-outline'}
                size={20}
                color={hasClashes ? (conflictReport.has_clashes ? theme.colors.error : '#D97706') : theme.colors.accent}
              />
              <AppText variant="title" style={{ fontWeight: '700' }}>
                Formulation Intelligence
              </AppText>
            </View>

            {/* Clashes */}
            {conflictReport.clash_warnings.map((clash, idx) => (
              <View key={`clash-${idx}`} style={[styles.warningBlock, { backgroundColor: '#FFF5F5', borderColor: '#FEB2B2' }]}>
                <Ionicons name="warning-outline" size={16} color="#C53030" />
                <AppText variant="caption" style={{ color: '#9B2C2C', flex: 1 }}>
                  {clash}
                </AppText>
              </View>
            ))}

            {/* Duplicates */}
            {conflictReport.duplicate_active_warnings.map((dup, idx) => (
              <View key={`dup-${idx}`} style={[styles.warningBlock, { backgroundColor: '#FFFBEB', borderColor: '#FDE68A' }]}>
                <Ionicons name="copy-outline" size={16} color="#D97706" />
                <AppText variant="caption" style={{ color: '#92400E', flex: 1 }}>
                  {dup}
                </AppText>
              </View>
            ))}

            {/* Synergies */}
            {conflictReport.synergies.map((syn, idx) => (
              <View key={`syn-${idx}`} style={[styles.warningBlock, { backgroundColor: theme.colors.surfaceElevated, borderColor: theme.colors.accentSoft }]}>
                <Ionicons name="checkmark-circle-outline" size={16} color={theme.colors.accent} />
                <AppText variant="caption" style={{ color: theme.colors.textPrimary, flex: 1 }}>
                  {syn}
                </AppText>
              </View>
            ))}
          </Card>
        ) : null}

        {/* 3. STEP-BY-STEP VERTICAL TIMELINE */}
        <View style={styles.sectionHeaderRow}>
          <View>
            <AppText variant="h2">Step-by-Step Sequence</AppText>
            <AppText variant="caption" tone="secondary">
              Recommended application rhythm
            </AppText>
          </View>
          <Button
            label="Add Product"
            variant="secondary"
            onPress={handleOpenAddModal}
          />
        </View>

        {items.length === 0 ? (
          <Card elevated style={styles.emptyCard}>
            <Ionicons name="calendar-outline" size={32} color={theme.colors.textMuted} />
            <AppText variant="title">No Products in this Routine</AppText>
            <AppText variant="caption" tone="secondary" style={{ textAlign: 'center' }}>
              Add a verified cleanser, serum, or moisturizer to assemble your daily sequence.
            </AppText>
            <Button label="Add Product" onPress={handleOpenAddModal} />
          </Card>
        ) : (
          <View style={styles.timelineList}>
            {items.map((item, index) => {
              const isFirst = index === 0;
              const isLast = index === items.length - 1;

              return (
                <View key={item.id} style={styles.timelineItemWrap}>
                  {/* Step Number Spine */}
                  <View style={styles.timelineSpine}>
                    <View style={[styles.stepCircle, { backgroundColor: theme.colors.accent }]}>
                      <AppText variant="caption" style={{ color: theme.colors.onAccent, fontWeight: '700' }}>
                        {index + 1}
                      </AppText>
                    </View>
                    {!isLast ? <View style={[styles.spineLine, { backgroundColor: theme.colors.border }]} /> : null}
                  </View>

                  {/* Step Card Content */}
                  <Card elevated style={styles.stepCard}>
                    <View style={styles.stepCardTop}>
                      <View style={{ flex: 1, gap: 2 }}>
                        <AppText variant="title" style={{ fontSize: 16 }}>
                          {item.product_title || item.custom_item_name || 'Wellness Product'}
                        </AppText>
                        <AppText variant="micro" tone="secondary">
                          {item.dosage || 'Standard dose'} · {item.custom_instructions || 'Apply evenly'}
                        </AppText>
                      </View>

                      {/* Reorder and Delete Actions */}
                      <View style={styles.stepActionRow}>
                        <Pressable
                          onPress={() => void handleMoveStep(index, 'up')}
                          disabled={isFirst}
                          hitSlop={6}
                          style={[styles.stepShiftBtn, isFirst && { opacity: 0.3 }]}
                          accessibilityLabel="Move step up"
                        >
                          <Ionicons name="arrow-up" size={16} color={theme.colors.textPrimary} />
                        </Pressable>
                        <Pressable
                          onPress={() => void handleMoveStep(index, 'down')}
                          disabled={isLast}
                          hitSlop={6}
                          style={[styles.stepShiftBtn, isLast && { opacity: 0.3 }]}
                          accessibilityLabel="Move step down"
                        >
                          <Ionicons name="arrow-down" size={16} color={theme.colors.textPrimary} />
                        </Pressable>
                        <Pressable
                          onPress={() => handleRemoveItem(index)}
                          hitSlop={6}
                          style={styles.stepShiftBtn}
                          accessibilityLabel="Remove step"
                        >
                          <Ionicons name="close" size={16} color={theme.colors.error} />
                        </Pressable>
                      </View>
                    </View>
                  </Card>
                </View>
              );
            })}
          </View>
        )}

        {/* 4. ROUTINE SETTINGS & SCHEDULE */}
        <Card elevated style={styles.card}>
          <AppText variant="title">Ritual Settings</AppText>

          <View style={styles.inputGroup}>
            <AppText variant="caption" tone="secondary">Routine Name</AppText>
            <TextInput
              value={title}
              onChangeText={setTitle}
              style={[
                styles.textInput,
                { backgroundColor: theme.colors.surface, borderColor: theme.colors.border, color: theme.colors.textPrimary },
              ]}
            />
          </View>

          <View style={styles.inputGroup}>
            <AppText variant="caption" tone="secondary">Time Category</AppText>
            <View style={styles.pillRow}>
              {(['morning', 'evening', 'custom'] as const).map((cat) => (
                <Pressable
                  key={cat}
                  onPress={() => setCategory(cat)}
                  style={[
                    styles.categoryPill,
                    {
                      backgroundColor: category === cat ? theme.colors.accentSoft : theme.colors.surfaceMuted,
                      borderColor: category === cat ? theme.colors.accent : theme.colors.border,
                    },
                  ]}
                >
                  <AppText
                    variant="caption"
                    style={{
                      fontWeight: category === cat ? '700' : '500',
                      color: category === cat ? theme.colors.textPrimary : theme.colors.textMuted,
                      textTransform: 'capitalize',
                    }}
                  >
                    {cat}
                  </AppText>
                </Pressable>
              ))}
            </View>
          </View>

          {/* Active Days */}
          <View style={styles.inputGroup}>
            <AppText variant="caption" tone="secondary">Active Days</AppText>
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
          </View>

          {/* Description / Notes */}
          <View style={styles.inputGroup}>
            <AppText variant="caption" tone="secondary">Personal Intentions & Notes</AppText>
            <TextInput
              value={description}
              onChangeText={setDescription}
              multiline
              numberOfLines={3}
              style={[
                styles.textInput,
                styles.textArea,
                { backgroundColor: theme.colors.surface, borderColor: theme.colors.border, color: theme.colors.textPrimary },
              ]}
            />
          </View>

          <Button
            label="Save Routine Changes"
            onPress={() => void handleSaveDetails()}
            loading={saving}
            style={{ marginTop: Spacing.xs }}
          />
        </Card>
      </ScrollView>

      {/* ADD PRODUCT MODAL */}
      <Modal
        visible={addModalVisible}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={() => setAddModalVisible(false)}
      >
        <ScreenContainer mode="themed" padded={false}>
          <View style={styles.modalHeader}>
            <AppText variant="h3">Add Product to Routine</AppText>
            <Pressable onPress={() => setAddModalVisible(false)} hitSlop={10}>
              <Ionicons name="close" size={22} color={theme.colors.textPrimary} />
            </Pressable>
          </View>

          <ScrollView contentContainerStyle={styles.modalScroll}>
            {loadingProducts ? (
              <ActivityIndicator size="small" color={theme.colors.accent} style={{ marginTop: Spacing.xl }} />
            ) : availableProducts.length === 0 ? (
              <AppText variant="caption" tone="secondary" style={{ textAlign: 'center', marginTop: Spacing.xl }}>
                No products found in catalogue.
              </AppText>
            ) : (
              availableProducts.map((p) => (
                <Pressable
                  key={p.id}
                  onPress={() => void handleSelectProductToAdd(p)}
                  style={[styles.prodSelectRow, { borderColor: theme.colors.border, backgroundColor: theme.colors.surfaceElevated }]}
                >
                  <View style={{ flex: 1, gap: 2 }}>
                    <AppText variant="body" style={{ fontWeight: '600' }}>{p.title}</AppText>
                    <AppText variant="micro" tone="secondary">
                      {p.brand_name} · {p.category.toUpperCase()}
                    </AppText>
                  </View>
                  <Ionicons name="add-circle-outline" size={22} color={theme.colors.accent} />
                </Pressable>
              ))
            )}
          </ScrollView>
        </ScreenContainer>
      </Modal>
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
    paddingBottom: 70,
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
  mosiCard: {
    padding: Spacing.md,
    gap: Spacing.sm,
  },
  mosiRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  mosiActionRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.xs,
    paddingTop: Spacing.xxs,
  },
  mosiPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: Spacing.sm,
    paddingVertical: 5,
    borderRadius: Radii.pill,
  },
  card: {
    gap: Spacing.sm,
  },
  cardHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
  },
  warningBlock: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
    padding: Spacing.xs,
    borderRadius: Radii.sm,
    borderWidth: 1,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: Spacing.xs,
  },
  timelineList: {
    gap: Spacing.sm,
  },
  timelineItemWrap: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  timelineSpine: {
    alignItems: 'center',
    width: 28,
  },
  stepCircle: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  spineLine: {
    width: 2,
    flex: 1,
    marginVertical: 4,
  },
  stepCard: {
    flex: 1,
    padding: Spacing.sm,
  },
  stepCardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.xs,
  },
  stepActionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  stepShiftBtn: {
    width: 28,
    height: 28,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyCard: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.sm,
    padding: Spacing.xl,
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
  pillRow: {
    flexDirection: 'row',
    gap: Spacing.xs,
  },
  categoryPill: {
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.xs,
    borderRadius: Radii.pill,
    borderWidth: 1,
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
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: Spacing.lg,
  },
  modalScroll: {
    paddingHorizontal: Spacing.lg,
    gap: Spacing.sm,
    paddingBottom: 40,
  },
  prodSelectRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: Spacing.md,
    borderRadius: Radii.md,
    borderWidth: 1,
  },
});
