import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Mosi } from '../../src/components/mosi';
import { AppText, Button, Card, ScreenContainer } from '../../src/components/ui';
import { Spacing, useTheme } from '../../src/theme';

export default function MosiAssistantModalScreen() {
  const { theme } = useTheme();

  return (
    <ScreenContainer mode="themed">
      <View style={styles.header}>
        <AppText variant="h3">Ask Mosi</AppText>
        <Pressable
          onPress={() => router.back()}
          accessibilityRole="button"
          accessibilityLabel="Close assistant"
          hitSlop={12}
        >
          <Ionicons name="close" size={24} color={theme.colors.textPrimary} />
        </Pressable>
      </View>

      <View style={styles.body}>
        <Mosi state="listening" size="lg" variant="themed" />
        <AppText variant="h2" style={styles.centered}>
          Hi, I’m Mosi.
        </AppText>
        <Card style={styles.card}>
          <AppText variant="title">GroqCloud RAG Wellness Assistant (Phase 3)</AppText>
          <AppText variant="body" tone="secondary">
            In Phase 3, I will connect securely to the FastAPI GroqCloud endpoint with verified Man Matters, Be Bodywise, and Little Joys product context to help with ingredients, routines, and wellness questions.
          </AppText>
        </Card>
        <Button label="Got it" onPress={() => router.back()} />
      </View>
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
  body: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    gap: Spacing.md,
  },
  centered: {
    textAlign: 'center',
  },
  card: {
    width: '100%',
    gap: Spacing.xs,
  },
});
