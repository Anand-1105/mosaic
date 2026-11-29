import React from 'react';
import { StyleSheet, View } from 'react-native';

import { Mosi } from '../../src/components/mosi';
import { AppText, Card, ScreenContainer } from '../../src/components/ui';
import { Spacing } from '../../src/theme';

export default function DiscoverTabScreen() {
  return (
    <ScreenContainer mode="themed">
      <View style={styles.container}>
        <Mosi state="idle" size="md" variant="themed" />
        <AppText variant="h2">Discover</AppText>
        <Card style={styles.card}>
          <AppText variant="title">Verified Mosaic Catalogue (Phase 2)</AppText>
          <AppText variant="body" tone="secondary">
            Product search, ingredient breakdowns, usage instructions, and precautions for Man Matters, Be Bodywise, and Little Joys will load from the Supabase catalogue in Phase 2.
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
