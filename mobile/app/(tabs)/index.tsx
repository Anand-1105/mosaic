import { Ionicons } from '@expo/vector-icons';
import { router, useFocusEffect } from 'expo-router';
import React, { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';

import { MilestoneCelebrationModal } from '../../src/components/celebration/MilestoneCelebrationModal';
import { Mosi } from '../../src/components/mosi';
import { AppText, Button, Card, ScreenContainer } from '../../src/components/ui';
import { MOSAIC_BRANDS } from '../../src/features/onboarding/constants';
import { useOnboarding } from '../../src/providers/OnboardingProvider';
import { api } from '../../src/services/apiClient';
import { Radii, Shadows, Spacing, useTheme } from '../../src/theme';
import type {
  Routine,
  RoutineSummaryStats,
  ScanHistoryItem,
  WeeklyWellnessSummary,
} from '../../src/types/api';

export default function HomeTabScreen() {
  const { theme } = useTheme();
  const { state } = useOnboarding();

  const [routines, setRoutines] = useState<Routine[]>([]);
  const [stats, setStats] = useState<RoutineSummaryStats>({
    active_routines_count: 0,
    completed_today_count: 0,
    total_due_today_count: 0,
    current_streak_days: 0,
  });
  const [weeklySummary, setWeeklySummary] = useState<WeeklyWellnessSummary | null>(null);
  const [recentScans, setRecentScans] = useState<ScanHistoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [celebrationVisible, setCelebrationVisible] = useState(false);
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [offlineBanner, setOfflineBanner] = useState<string | null>(null);

  const fetchDashboardData = useCallback(async () => {
    try {
      setLoadError(null);
      const [routinesList, summaryStats, summaryRes, scansRes] = await Promise.allSettled([
        api.getRoutines(),
        api.getRoutineSummary(),
        api.getWeeklyWellnessSummary(),
        api.getScanHistory(),
      ]);

      if (routinesList.status === 'fulfilled') setRoutines(routinesList.value);
      if (summaryStats.status === 'fulfilled') setStats(summaryStats.value);
      if (summaryRes.status === 'fulfilled') setWeeklySummary(summaryRes.value);
      if (scansRes.status === 'fulfilled') setRecentScans(scansRes.value.items.slice(0, 3));

      const net = api.getNetworkState();
      if (net.isUsingCachedData || net.queuedCount > 0) {
        setOfflineBanner(
          net.queuedCount > 0
            ? `Offline · ${net.queuedCount} routine completion(s) queued to sync when online.`
            : 'Offline mode · Showing previously cached routine data.'
        );
      } else {
        setOfflineBanner(null);
      }
    } catch (err: any) {
      setLoadError(err?.message || 'Unable to sync dashboard.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void fetchDashboardData();
    }, [fetchDashboardData])
  );

  const onRefresh = () => {
    setRefreshing(true);
    void fetchDashboardData();
  };

  const handleToggleRoutineStatus = async (routine: Routine) => {
    if (togglingId === routine.id) return;
    const nextStatus = routine.is_completed_today ? 'skipped' : 'completed';
    setTogglingId(routine.id);
    try {
      const logRes = await api.logRoutine({
        routine_id: routine.id,
        status: nextStatus,
      });

      if (logRes?.queuedOffline) {
        setRoutines((prev) =>
          prev.map((r) => (r.id === routine.id ? { ...r, is_completed_today: nextStatus === 'completed' } : r))
        );
        setOfflineBanner('Offline · Completion saved locally and queued to sync once connected.');
        return;
      }

      void fetchDashboardData();

      if (nextStatus === 'completed') {
        const check = await api.checkMilestones();
        if (check.trigger_mosi_celebration) {
          setCelebrationVisible(true);
        }
      }
    } catch (err: any) {
      Alert.alert('Update Failed', err?.message || 'Could not update routine status.');
    } finally {
      setTogglingId(null);
    }
  };

  const brandNames = MOSAIC_BRANDS.filter((b) =>
    state.selectedBrands.includes(b.id),
  ).map((b) => b.name);

  const currentStreak = weeklySummary?.current_streak_days ?? stats.current_streak_days;
  const mosiMood = currentStreak >= 7 ? 'celebrating' : currentStreak >= 3 ? 'encouraging' : 'greeting';

  return (
    <ScreenContainer mode="themed" padded={false}>
      {/* Dashboard Top Header */}
      <View style={styles.header}>
        <View style={styles.greetingGroup}>
          <AppText variant="caption" tone="secondary">
            Mosaic SmartCare · {theme.name}
          </AppText>
          <AppText variant="h1">
            {state.displayName.trim() ? `Hello, ${state.displayName.trim()}` : 'Your Wellness Space'}
          </AppText>
        </View>
        <Mosi
          state={mosiMood}
          size="sm"
          variant="themed"
        />
      </View>

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
      >
        {offlineBanner ? (
          <Card elevated style={{ backgroundColor: theme.colors.surfaceMuted, padding: Spacing.sm }}>
            <AppText variant="micro" tone="secondary">
              {offlineBanner}
            </AppText>
          </Card>
        ) : null}

        {loadError && routines.length === 0 ? (
          <Card elevated style={{ gap: Spacing.xs }}>
            <AppText variant="caption" tone="secondary">
              {loadError}
            </AppText>
            <Button label="Retry Sync" variant="secondary" onPress={onRefresh} />
          </Card>
        ) : null}

        {/* 1. Weekly Consistency Rhythm Card */}
        <Card elevated style={styles.statsCard}>
          <View style={styles.statsTopRow}>
            <View style={styles.streakBadge}>
              <Ionicons name="flame" size={20} color={theme.colors.accent} />
              <AppText variant="title" style={{ color: theme.colors.textPrimary, fontWeight: '700' }}>
                {currentStreak} Day Rhythm
              </AppText>
            </View>
            <View style={[styles.progressPill, { backgroundColor: theme.colors.surfaceMuted }]}>
              <AppText variant="micro" tone="secondary" style={{ fontWeight: '600' }}>
                {weeklySummary ? `${weeklySummary.consistency_rate_pct}% WEEKLY` : `${stats.completed_today_count} / ${stats.total_due_today_count} TODAY`}
              </AppText>
            </View>
          </View>

          {/* 7-Day Day-by-Day Rhythm Tracker */}
          {weeklySummary?.daily_history && weeklySummary.daily_history.length > 0 ? (
            <View style={styles.weekRhythmRow}>
              {weeklySummary.daily_history.map((day) => (
                <View key={day.date} style={styles.dayCol}>
                  <AppText variant="micro" tone="secondary" style={styles.dayLabel}>
                    {day.day_name}
                  </AppText>
                  <View
                    style={[
                      styles.dayCircle,
                      {
                        backgroundColor: day.completed ? theme.colors.accent : theme.colors.surfaceMuted,
                        borderColor: day.completed ? theme.colors.accent : theme.colors.border,
                      },
                    ]}
                  >
                    {day.completed ? (
                      <Ionicons name="checkmark" size={12} color={theme.colors.onAccent} />
                    ) : (
                      <View style={[styles.dayDot, { backgroundColor: theme.colors.textMuted }]} />
                    )}
                  </View>
                </View>
              ))}
            </View>
          ) : null}

          <AppText variant="caption" tone="secondary" style={{ marginTop: Spacing.xxs }}>
            {weeklySummary?.non_causal_disclaimer ||
              'Consistency is about showing up for yourself with gentle rhythm, not perfection.'}
          </AppText>
        </Card>

        {/* 2. Multi-Domain Routine Coverage */}
        {weeklySummary?.domain_coverage && weeklySummary.domain_coverage.length > 0 ? (
          <View style={styles.domainCoverageSection}>
            <View style={styles.sectionHeader}>
              <AppText variant="title" style={{ fontWeight: '700' }}>Habit Rhythm Coverage</AppText>
            </View>
            <View style={styles.domainChipRow}>
              {weeklySummary.domain_coverage.map((dom) => (
                <View
                  key={dom.domain}
                  style={[
                    styles.domainChip,
                    {
                      backgroundColor: dom.is_active ? theme.colors.surfaceElevated : theme.colors.surfaceMuted,
                      borderColor: dom.is_active ? theme.colors.accent : theme.colors.border,
                    },
                  ]}
                >
                  <Ionicons
                    name={dom.domain === 'skincare' ? 'sparkles-outline' : dom.domain === 'haircare' ? 'cut-outline' : 'leaf-outline'}
                    size={16}
                    color={dom.is_active ? theme.colors.accent : theme.colors.textMuted}
                  />
                  <AppText
                    variant="caption"
                    style={{
                      fontWeight: dom.is_active ? '700' : '500',
                      color: dom.is_active ? theme.colors.textPrimary : theme.colors.textMuted,
                      textTransform: 'capitalize',
                    }}
                  >
                    {dom.domain}
                  </AppText>
                </View>
              ))}
            </View>
          </View>
        ) : null}

        {/* 3. Actionable Wellness Insights Cards */}
        {weeklySummary?.insights && weeklySummary.insights.length > 0 ? (
          <View style={styles.insightsList}>
            {weeklySummary.insights.map((card) => (
              <Card
                key={card.id}
                elevated
                style={[
                  styles.insightCard,
                  {
                    borderLeftWidth: 4,
                    borderLeftColor: card.category === 'celebration' ? theme.colors.accent : theme.colors.border,
                  },
                ]}
              >
                <View style={styles.insightHeader}>
                  <Ionicons
                    name={card.category === 'celebration' ? 'trophy-outline' : card.category === 'formulation_note' ? 'flask-outline' : 'bulb-outline'}
                    size={18}
                    color={theme.colors.accent}
                  />
                  <AppText variant="title" style={{ fontSize: 15, fontWeight: '700' }}>
                    {card.title}
                  </AppText>
                </View>
                <AppText variant="body" tone="secondary" style={{ fontSize: 13, lineHeight: 18 }}>
                  {card.message}
                </AppText>
                {card.action_label && card.action_route ? (
                  <Button
                    label={card.action_label}
                    variant="secondary"
                    onPress={() => router.push(card.action_route as never)}
                    style={{ alignSelf: 'flex-start', marginTop: Spacing.xxs }}
                  />
                ) : null}
              </Card>
            ))}
          </View>
        ) : null}

        {/* 4. Recent Scans Quick Surface */}
        {recentScans.length > 0 ? (
          <View style={styles.recentScansSection}>
            <View style={styles.sectionHeader}>
              <View>
                <AppText variant="title" style={{ fontWeight: '700' }}>Recent Product Scans</AppText>
                <AppText variant="micro" tone="secondary">Universal AI scanner reports</AppText>
              </View>
              <Pressable onPress={() => router.push('/(tabs)/scan' as never)}>
                <AppText variant="caption" style={{ color: theme.colors.accent, fontWeight: '600' }}>
                  Open Scanner
                </AppText>
              </Pressable>
            </View>

            <View style={styles.scanCardsRow}>
              {recentScans.map((scan) => (
                <Pressable
                  key={scan.id}
                  onPress={() => router.push('/(tabs)/scan' as never)}
                  style={[styles.scanQuickCard, { backgroundColor: theme.colors.surfaceElevated, borderColor: theme.colors.border }]}
                >
                  <Ionicons name="scan-circle-outline" size={22} color={theme.colors.accent} />
                  <View style={{ flex: 1, gap: 2 }}>
                    <AppText variant="title" numberOfLines={1} style={{ fontSize: 14 }}>
                      {scan.product_name || 'Scanned Label'}
                    </AppText>
                    <AppText variant="micro" tone="secondary" numberOfLines={1}>
                      {scan.brand_name || 'External Brand'} · {scan.category}
                    </AppText>
                  </View>
                  <Ionicons name="chevron-forward" size={16} color={theme.colors.textMuted} />
                </Pressable>
              ))}
            </View>
          </View>
        ) : null}

        {/* 5. Today's Routines Section */}
        <View style={styles.sectionHeader}>
          <View>
            <AppText variant="h2">Today's Routines</AppText>
            <AppText variant="caption" tone="secondary">
              Tap checkmark to log completion
            </AppText>
          </View>
          <Pressable
            onPress={() => router.push('/routine/new' as never)}
            accessibilityRole="button"
            accessibilityLabel="Create routine"
            style={[styles.addBtn, { backgroundColor: theme.colors.accent }]}
          >
            <Ionicons name="add" size={20} color={theme.colors.onAccent} />
          </Pressable>
        </View>

        {loading ? (
          <ActivityIndicator color={theme.colors.accent} />
        ) : routines.length === 0 ? (
          <Card elevated style={styles.emptyCard}>
            <Mosi state="encouraging" size="md" variant="themed" />
            <AppText variant="title">No routines created yet</AppText>
            <AppText variant="caption" tone="secondary" style={{ textAlign: 'center' }}>
              Create your morning or evening routine to start tracking habits and receiving smart reminders.
            </AppText>
            <Button
              label="Create First Routine"
              onPress={() => router.push('/routine/new' as never)}
              style={{ marginTop: Spacing.xs }}
            />
          </Card>
        ) : (
          <View style={styles.routineList}>
            {routines.map((r) => {
              const isDone = r.is_completed_today;
              return (
                <Card
                  key={r.id}
                  elevated
                  style={[
                    styles.routineCard,
                    isDone && { borderColor: theme.colors.accent, backgroundColor: theme.colors.surfaceElevated },
                  ]}
                >
                  <View style={styles.routineRow}>
                    <Pressable
                      onPress={() => void handleToggleRoutineStatus(r)}
                      hitSlop={8}
                      accessibilityRole="checkbox"
                      accessibilityState={{ checked: isDone }}
                      accessibilityLabel={`Mark ${r.title} ${isDone ? 'incomplete' : 'complete'}`}
                      style={[
                        styles.checkCircle,
                        {
                          backgroundColor: isDone ? theme.colors.accent : 'transparent',
                          borderColor: isDone ? theme.colors.accent : theme.colors.border,
                        },
                      ]}
                    >
                      {isDone ? (
                        <Ionicons name="checkmark" size={16} color={theme.colors.onAccent} />
                      ) : null}
                    </Pressable>

                    <Pressable
                      onPress={() => router.push(`/routine/${r.id}` as never)}
                      style={styles.routineTextWrap}
                    >
                      <AppText
                        variant="title"
                        style={[
                          styles.routineTitle,
                          isDone && { textDecorationLine: 'line-through', opacity: 0.7 },
                        ]}
                      >
                        {r.title}
                      </AppText>
                      <AppText variant="micro" tone="secondary">
                        {r.category.toUpperCase()} · {r.items.length} PRODUCTS · {r.scheduled_time}
                      </AppText>
                    </Pressable>

                    <Pressable
                      onPress={() => router.push(`/routine/${r.id}` as never)}
                      hitSlop={8}
                    >
                      <Ionicons name="ellipsis-vertical" size={18} color={theme.colors.textMuted} />
                    </Pressable>
                  </View>
                </Card>
              );
            })}
          </View>
        )}

        {/* Selected Mosaic Brands & Discover CTA */}
        <Card elevated style={styles.brandCard}>
          <AppText variant="title">Your Mosaic Brands</AppText>
          <AppText variant="body" tone="secondary">
            {brandNames.length > 0 ? brandNames.join(' · ') : 'All Mosaic brands active.'}
          </AppText>
          <Button
            label="Explore Verified Products"
            variant="secondary"
            onPress={() => router.push('/(tabs)/discover' as never)}
          />
        </Card>
      </ScrollView>

      {/* Mosi 10-Day Milestone Celebration */}
      <MilestoneCelebrationModal
        visible={celebrationVisible}
        onDismiss={() => setCelebrationVisible(false)}
        milestoneTitle="10-Day Momentum"
        streakDays={10}
      />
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
    paddingBottom: Spacing.xs,
  },
  greetingGroup: {
    flex: 1,
    gap: 2,
  },
  scrollContent: {
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md,
    gap: Spacing.lg,
    paddingBottom: 110,
  },
  statsCard: {
    gap: Spacing.sm,
    padding: Spacing.md,
  },
  statsTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  streakBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  progressPill: {
    paddingHorizontal: Spacing.sm,
    paddingVertical: 3,
    borderRadius: Radii.pill,
  },
  weekRhythmRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: Spacing.xs,
  },
  dayCol: {
    alignItems: 'center',
    gap: 4,
  },
  dayLabel: {
    fontWeight: '600',
    fontSize: 10,
  },
  dayCircle: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dayDot: {
    width: 4,
    height: 4,
    borderRadius: 2,
  },
  domainCoverageSection: {
    gap: Spacing.xs,
  },
  domainChipRow: {
    flexDirection: 'row',
    gap: Spacing.xs,
  },
  domainChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: Spacing.sm,
    paddingVertical: Spacing.xs,
    borderRadius: Radii.pill,
    borderWidth: 1,
  },
  insightsList: {
    gap: Spacing.xs,
  },
  insightCard: {
    padding: Spacing.sm,
    gap: Spacing.xxs,
  },
  insightHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
  },
  recentScansSection: {
    gap: Spacing.xs,
  },
  scanCardsRow: {
    gap: Spacing.xs,
  },
  scanQuickCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    padding: Spacing.sm,
    borderRadius: Radii.md,
    borderWidth: 1,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  addBtn: {
    width: 38,
    height: 38,
    borderRadius: Radii.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyCard: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.sm,
    padding: Spacing.xl,
  },
  routineList: {
    gap: Spacing.sm,
  },
  routineCard: {
    padding: Spacing.md,
  },
  routineRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  checkCircle: {
    width: 26,
    height: 26,
    borderRadius: Radii.pill,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  routineTextWrap: {
    flex: 1,
    gap: 2,
  },
  routineTitle: {
    fontSize: 16,
  },
  brandCard: {
    gap: Spacing.sm,
  },
});
