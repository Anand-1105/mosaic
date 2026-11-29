import * as Haptics from 'expo-haptics';
import React from 'react';
import { Pressable, StyleSheet } from 'react-native';

import { Radii, Spacing, useTheme } from '../../theme';
import { AppText } from './AppText';

export interface ChipProps {
  label: string;
  selected?: boolean;
  onPress: () => void;
  mode?: 'themed' | 'editorial';
}

export const Chip: React.FC<ChipProps> = ({
  label,
  selected = false,
  onPress,
  mode = 'themed',
}) => {
  const { theme, editorialTheme } = useTheme();
  const active = mode === 'editorial' ? editorialTheme : theme;

  return (
    <Pressable
      onPress={() => {
        void Haptics.selectionAsync().catch(() => undefined);
        onPress();
      }}
      accessibilityRole="checkbox"
      accessibilityState={{ checked: selected }}
      style={({ pressed }) => [
        styles.chip,
        {
          backgroundColor: selected ? active.colors.accent : active.colors.surface,
          borderColor: selected ? active.colors.accent : active.colors.border,
          opacity: pressed ? 0.85 : 1,
        },
      ]}
    >
      <AppText
        variant="body"
        mode={mode}
        style={[
          styles.text,
          { color: selected ? active.colors.onAccent : active.colors.textPrimary },
        ]}
      >
        {label}
      </AppText>
    </Pressable>
  );
};

const styles = StyleSheet.create({
  chip: {
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    borderRadius: Radii.pill,
    borderWidth: 1,
  },
  text: {
    fontWeight: '500',
  },
});
