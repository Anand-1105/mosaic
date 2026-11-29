import * as Haptics from 'expo-haptics';
import React from 'react';
import { ActivityIndicator, Pressable, StyleSheet, type ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';

import { Motion, Radii, Spacing, Typography, useTheme } from '../../theme';
import { AppText } from './AppText';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

export interface ButtonProps {
  label: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary' | 'ghost';
  mode?: 'themed' | 'editorial';
  disabled?: boolean;
  loading?: boolean;
  fullWidth?: boolean;
  style?: ViewStyle;
  accessibilityLabel?: string;
}

export const Button: React.FC<ButtonProps> = ({
  label,
  onPress,
  variant = 'primary',
  mode = 'themed',
  disabled = false,
  loading = false,
  fullWidth = true,
  style,
  accessibilityLabel,
}) => {
  const { theme, editorialTheme } = useTheme();
  const active = mode === 'editorial' ? editorialTheme : theme;
  const scale = useSharedValue(1);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  const isDisabled = disabled || loading;

  const backgroundColor =
    variant === 'primary'
      ? active.colors.accent
      : variant === 'secondary'
        ? active.colors.surfaceMuted
        : 'transparent';

  const borderColor =
    variant === 'secondary'
      ? active.colors.border
      : variant === 'ghost'
        ? 'transparent'
        : active.colors.accent;

  const textColor =
    variant === 'primary' ? active.colors.onAccent : active.colors.textPrimary;

  const handlePressIn = () => {
    if (isDisabled) return;
    scale.value = withSpring(Motion.buttonPressScale, Motion.springSnappy);
  };

  const handlePressOut = () => {
    scale.value = withSpring(1, Motion.springSnappy);
  };

  const handlePress = () => {
    if (isDisabled) return;
    void Haptics.selectionAsync().catch(() => undefined);
    onPress();
  };

  return (
    <AnimatedPressable
      onPress={handlePress}
      onPressIn={handlePressIn}
      onPressOut={handlePressOut}
      disabled={isDisabled}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled: isDisabled, busy: loading }}
      style={[
        styles.button,
        fullWidth && styles.fullWidth,
        {
          backgroundColor,
          borderColor,
          opacity: isDisabled ? 0.5 : 1,
        },
        animatedStyle,
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={textColor} size="small" />
      ) : (
        <AppText
          variant="title"
          mode={mode}
          style={[styles.label, { color: textColor }]}
        >
          {label}
        </AppText>
      )}
    </AnimatedPressable>
  );
};

const styles = StyleSheet.create({
  button: {
    minHeight: 54,
    borderRadius: Radii.pill,
    borderWidth: 1,
    paddingHorizontal: Spacing.lg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fullWidth: {
    width: '100%',
  },
  label: {
    fontFamily: Typography.fontFamily.sansMedium,
    fontWeight: '600',
    letterSpacing: 0.1,
  },
});
