import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { AppText, Button, Card, ScreenContainer } from '../../src/components/ui';
import { MOSAIC_BRANDS } from '../../src/features/onboarding/constants';
import { useOnboarding } from '../../src/providers/OnboardingProvider';
import { api } from '../../src/services/apiClient';
import { Spacing, useTheme } from '../../src/theme';
import type { UserProfile } from '../../src/types/api';

export default function ProfileTabScreen() {
  const { theme } = useTheme();
  const { state, resetOnboarding } = useOnboarding();
  const [profile, setProfile] = useState<UserProfile | null>(null);

  useEffect(() => {
    let active = true;
    const loadProfile = async () => {
      try {
        const data = await api.getProfile();
        if (active) setProfile(data);
      } catch {
        // local onboarding state provides seamless fallback
      }
    };
    void loadProfile();
    return () => {
      active = false;
    };
  }, []);

  const activeBrands = MOSAIC_BRANDS.filter((b) =>
    state.selectedBrands.includes(b.id)
  ).map((b) => b.name);

  const handleReplayOnboarding = async () => {
    await api.signOut();
    await resetOnboarding();
    router.replace('/(onboarding)');
  };

  const handleSignOut = async () => {
    await api.signOut();
    await resetOnboarding();
    router.replace('/(onboarding)/auth');
  };

  const [sessionExpired, setSessionExpired] = useState(api.getNetworkState().sessionExpired);

  useEffect(() => {
    return api.subscribeNetworkState((net) => {
      setSessionExpired(net.sessionExpired);
    });
  }, []);

  const hasActiveSession =
    !sessionExpired && (Boolean(api.getToken()) || state.authMode === 'authenticated');

  const handleSignIn = () => {
    router.push('/(onboarding)/auth' as never);
  };

  return (
    <ScreenContainer mode="themed">
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.content}>
        <AppText variant="h1">Profile</AppText>

        <Card elevated style={styles.card}>
          <AppText variant="title">
            {profile?.display_name || state.displayName.trim() || 'Mosaic Member'}
          </AppText>
          <AppText variant="caption" tone="secondary">
            Brands: {activeBrands.length > 0 ? activeBrands.join(', ') : 'All Mosaic brands'}
          </AppText>
          <AppText variant="caption" tone="secondary">
            Account: {state.userEmail || profile?.email || 'Local wellness space'}
          </AppText>
          {state.wellnessConcerns.length > 0 ? (
            <AppText variant="micro" tone="accent" style={{ fontWeight: '600' }}>
              Focus: {state.wellnessConcerns.join(' · ')}
            </AppText>
          ) : null}
        </Card>

        {/* Purchase History & Orders Row */}
        <Pressable
          onPress={() => router.push('/orders' as never)}
          accessibilityRole="button"
          accessibilityLabel="Purchase history and reorder"
        >
          <Card style={styles.rowCard}>
            <View style={styles.rowLeft}>
              <Ionicons name="bag-check-outline" size={20} color={theme.colors.accent} />
              <View>
                <AppText variant="title">Purchase History & Orders</AppText>
                <AppText variant="caption" tone="secondary">
                  Recent deliveries, tracking & 1-tap reorders
                </AppText>
              </View>
            </View>
            <Ionicons name="chevron-forward" size={18} color={theme.colors.textMuted} />
          </Card>
        </Pressable>

        {/* Appearance Row */}
        <Pressable
          onPress={() => router.push('/settings/appearance' as never)}
          accessibilityRole="button"
          accessibilityLabel="Appearance and themes"
        >
          <Card style={styles.rowCard}>
            <View style={styles.rowLeft}>
              <Ionicons name="color-palette-outline" size={20} color={theme.colors.accent} />
              <View>
                <AppText variant="title">Appearance</AppText>
                <AppText variant="caption" tone="secondary">
                  Current palette: {theme.name}
                </AppText>
              </View>
            </View>
            <Ionicons name="chevron-forward" size={18} color={theme.colors.textMuted} />
          </Card>
        </Pressable>

        {/* Notifications & Reminders Row */}
        <Pressable
          onPress={() => router.push('/settings/notifications' as never)}
          accessibilityRole="button"
          accessibilityLabel="Notification and reminder settings"
        >
          <Card style={styles.rowCard}>
            <View style={styles.rowLeft}>
              <Ionicons name="notifications-outline" size={20} color={theme.colors.accent} />
              <View>
                <AppText variant="title">Smart Notifications</AppText>
                <AppText variant="caption" tone="secondary">
                  Daily reminders, quiet hours & schedule
                </AppText>
              </View>
            </View>
            <Ionicons name="chevron-forward" size={18} color={theme.colors.textMuted} />
          </Card>
        </Pressable>

        {/* Brand Preferences Row */}
        <Pressable
          onPress={() => router.push('/(onboarding)/brands' as never)}
          accessibilityRole="button"
          accessibilityLabel="Manage Mosaic brands"
        >
          <Card style={styles.rowCard}>
            <View style={styles.rowLeft}>
              <Ionicons name="shield-checkmark-outline" size={20} color={theme.colors.accent} />
              <View>
                <AppText variant="title">Mosaic Brands</AppText>
                <AppText variant="caption" tone="secondary">
                  Update active brand catalogue filters
                </AppText>
              </View>
            </View>
            <Ionicons name="chevron-forward" size={18} color={theme.colors.textMuted} />
          </Card>
        </Pressable>

        {/* Mosi's Wellness Assessment Row */}
        <Pressable
          onPress={() => router.push('/(onboarding)/personalisation' as never)}
          accessibilityRole="button"
          accessibilityLabel="Take or update Mosi's wellness assessment"
        >
          <Card style={styles.rowCard}>
            <View style={styles.rowLeft}>
              <Ionicons name="sparkles-outline" size={20} color={theme.colors.accent} />
              <View>
                <AppText variant="title">Mosi's Wellness Assessment</AppText>
                <AppText variant="caption" tone="secondary">
                  Update skin, hair & nutrition goals for personalized scoring
                </AppText>
              </View>
            </View>
            <Ionicons name="chevron-forward" size={18} color={theme.colors.textMuted} />
          </Card>
        </Pressable>

        {!hasActiveSession ? (
          <Button
            label="Sign In / Create Account"
            variant="primary"
            onPress={handleSignIn}
            style={{ marginTop: Spacing.sm }}
          />
        ) : (
          <Button
            label="Sign Out"
            variant="secondary"
            onPress={() => void handleSignOut()}
            style={{ marginTop: Spacing.sm }}
          />
        )}

        <Button
          label="Replay Onboarding Flow"
          variant="secondary"
          onPress={() => void handleReplayOnboarding()}
        />
      </ScrollView>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  content: {
    gap: Spacing.md,
    paddingBottom: 110,
  },
  card: {
    gap: Spacing.xs,
  },
  rowCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  rowLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
});
