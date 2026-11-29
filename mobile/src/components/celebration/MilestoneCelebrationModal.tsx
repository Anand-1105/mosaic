import React, { useEffect } from 'react';
import { Dimensions, Modal, StyleSheet, TouchableOpacity, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';

import { Mosi } from '../mosi';
import { AppText, Button, Card } from '../ui';
import { Spacing } from '../../theme';

interface MilestoneCelebrationModalProps {
  visible: boolean;
  onDismiss: () => void;
  milestoneTitle?: string;
  streakDays?: number;
}

const { width, height } = Dimensions.get('window');

const CONFETTI_COUNT = 30;
const CONFETTI_COLORS = ['#EFA16E', '#55765C', '#6E56CF', '#FFD166', '#06D6A0', '#118AB2'];

function ConfettiPiece({ index }: { index: number }) {
  const startX = Math.random() * width;
  const targetY = height * 0.7 + Math.random() * 200;
  const rotateStart = Math.random() * 360;
  const rotateEnd = rotateStart + 360 + Math.random() * 360;
  const color = CONFETTI_COLORS[index % CONFETTI_COLORS.length];
  const size = 8 + (index % 6) * 2;

  const translateY = useSharedValue(-50);
  const rotation = useSharedValue(rotateStart);
  const opacity = useSharedValue(1);

  useEffect(() => {
    const delay = (index % 10) * 100;
    translateY.value = withDelay(
      delay,
      withTiming(targetY, { duration: 2200 })
    );
    rotation.value = withDelay(
      delay,
      withTiming(rotateEnd, { duration: 2200 })
    );
    opacity.value = withDelay(
      delay + 1600,
      withTiming(0, { duration: 600 })
    );
  }, []);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: startX },
      { translateY: translateY.value },
      { rotate: `${rotation.value}deg` },
    ],
    opacity: opacity.value,
  }));

  return (
    <Animated.View
      style={[
        styles.confetti,
        {
          width: size,
          height: size * (index % 2 === 0 ? 1.4 : 0.8),
          backgroundColor: color,
          borderRadius: index % 3 === 0 ? size / 2 : 2,
        },
        animatedStyle,
      ]}
    />
  );
}

export function MilestoneCelebrationModal({
  visible,
  onDismiss,
  milestoneTitle = '10-Day Momentum',
  streakDays = 10,
}: MilestoneCelebrationModalProps) {
  const scale = useSharedValue(0.8);
  const opacity = useSharedValue(0);

  useEffect(() => {
    if (visible) {
      scale.value = withSpring(1, { damping: 14, stiffness: 120 });
      opacity.value = withTiming(1, { duration: 300 });
    } else {
      scale.value = 0.8;
      opacity.value = 0;
    }
  }, [visible]);

  const modalStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
    opacity: opacity.value,
  }));

  if (!visible) return null;

  return (
    <Modal
      transparent
      animationType="fade"
      visible={visible}
      onRequestClose={onDismiss}
    >
      <View style={styles.overlay}>
        {/* Confetti rain background */}
        <View pointerEvents="none" style={StyleSheet.absoluteFill}>
          {Array.from({ length: CONFETTI_COUNT }).map((_, i) => (
            <ConfettiPiece key={i} index={i} />
          ))}
        </View>

        {/* Celebration Dialog Card */}
        <Animated.View style={[styles.dialogContainer, modalStyle]}>
          <Card style={styles.card} elevated>
            <View style={styles.mosiWrapper}>
              <Mosi state="celebrating" size="lg" variant="themed" />
            </View>

            <View style={styles.badgeWrapper}>
              <AppText variant="caption" tone="accent" style={styles.badgeText}>
                MILESTONE UNLOCKED
              </AppText>
            </View>

            <AppText variant="h2" style={{ textAlign: 'center' }}>
              {streakDays} Days of Consistency!
            </AppText>

            <AppText variant="title" tone="secondary" style={{ textAlign: 'center' }}>
              {milestoneTitle}
            </AppText>

            <AppText variant="body" style={styles.message}>
              You've nurtured your routine for {streakDays} days. Small, daily intentional acts build lifelong vitality. Mosi is cheering for you!
            </AppText>

            <View style={styles.actions}>
              <Button
                label="Continue My Journey"
                variant="primary"
                onPress={onDismiss}
              />
            </View>
          </Card>
        </Animated.View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.65)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: Spacing.lg,
  },
  confetti: {
    position: 'absolute',
    top: 0,
    left: 0,
  },
  dialogContainer: {
    width: '100%',
    maxWidth: 400,
  },
  card: {
    alignItems: 'center',
    paddingVertical: Spacing.xl,
    paddingHorizontal: Spacing.lg,
    borderRadius: 24,
    gap: Spacing.sm,
  },
  mosiWrapper: {
    marginBottom: Spacing.xs,
  },
  badgeWrapper: {
    backgroundColor: 'rgba(239, 161, 110, 0.15)',
    paddingVertical: 4,
    paddingHorizontal: Spacing.sm,
    borderRadius: 12,
  },
  badgeText: {
    fontWeight: '700',
    letterSpacing: 1,
  },
  message: {
    marginTop: Spacing.xs,
    marginBottom: Spacing.md,
    lineHeight: 22,
  },
  actions: {
    width: '100%',
    marginTop: Spacing.xs,
  },
});
