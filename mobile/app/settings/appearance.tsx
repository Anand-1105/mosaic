import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import React from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { ThemePaletteSelector } from '../../src/components/theme/ThemePaletteSelector';
import { AppText, Button, Card, ScreenContainer } from '../../src/components/ui';
import { useOnboarding } from '../../src/providers/OnboardingProvider';
import { Spacing, useTheme } from '../../src/theme';

export default function AppearanceSettingsScreen() {
  const { theme, selectedThemeId, resetToSystemDefault } = useTheme();
  const { setSelectedThemeId } = useOnboarding();

  return (
    <ScreenContainer mode="themed">
      <View style={styles.header}>
        <Pressable
          onPress={() => router.back()}
          accessibilityRole="button"
          accessibilityLabel="Back to profile"
          hitSlop={12}
          style={styles.backBtn}
        >
          <Ionicons name="arrow-back" size={22} color={theme.colors.textPrimary} />
        </Pressable>
        <AppText variant="h3">Appearance</AppText>
        <View style={styles.backBtn} />
      </View>

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.content}>
        <AppText variant="body" tone="secondary">
          Select a palette for Mosaic SmartCare. Your preference persists between sessions and syncs across devices once signed in.
        </AppText>

        <ThemePaletteSelector
          onSelectTheme={(id) => {
            void setSelectedThemeId(id);
          }}
        />

        <Card style={styles.systemCard}>
          <AppText variant="title">System Light / Dark Fallback</AppText>
          <AppText variant="caption" tone="secondary">
            {selectedThemeId
              ? `Explicitly using ${theme.name}. Reset below to follow your device’s light/dark setting.`
              : `Following device appearance (${theme.name}). Selecting any palette overrides this automatically.`}
          </AppText>
          {selectedThemeId ? (
            <Button
              label="Use System Default"
              variant="secondary"
              onPress={() => void resetToSystemDefault()}
            />
          ) : null}
        </Card>
      </ScrollView>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: Spacing.sm,
  },
  backBtn: {
    width: 36,
    height: 36,
    justifyContent: 'center',
  },
  content: {
    gap: Spacing.lg,
    paddingBottom: Spacing.xxl,
  },
  systemCard: {
    gap: Spacing.sm,
  },
});
