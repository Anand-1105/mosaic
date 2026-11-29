import React from 'react';
import { StyleSheet, View } from 'react-native';

import { Mosi } from '../../src/components/mosi';
import { AppText, Card, ScreenContainer } from '../../src/components/ui';
import { Spacing } from '../../src/theme';

export default function ScanTabScreen() {
  return (
    <ScreenContainer mode="themed">
      <View style={styles.container}>
        <Mosi state="scanning" size="md" variant="themed" />
        <AppText variant="h2">Label Scanner</AppText>
        <Card style={styles.card}>
          <AppText variant="title">Tesseract OCR Scanner (Phase 3)</AppText>
          <AppText variant="body" tone="secondary">
            Camera capture, label cropping, FastAPI Tesseract OCR extraction, and catalogue verification will be connected in Phase 3.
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
