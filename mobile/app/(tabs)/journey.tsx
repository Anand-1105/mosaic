import React from 'react';
import { StyleSheet, View } from 'react-native';

import { Mosi } from '../../src/components/mosi';
import { AppText, Card, ScreenContainer } from '../../src/components/ui';
import { Spacing } from '../../src/theme';

export default function JourneyTabScreen() {
  return (
    <ScreenContainer mode="themed">
      <View style={styles.container}>
        <Mosi state="encouraging" size="md" variant="themed" />
        <AppText variant="h2">My Journey</AppText>
        <Card style={styles.card}>
          <AppText variant="title">Progress & Streaks (Phase 4)</AppText>
          <AppText variant="body" tone="secondary">
            Private Cloudinary progress photos, routine consistency logs, milestone badges, and 10-day celebrations arrive in Phase 4.
          </AppText>
        </Card>
      </View>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: 'center',
    gap: Spacing.md,
  },
  card: {
    gap: Spacing.xs,
  },
});
