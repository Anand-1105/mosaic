import React from 'react';
import { StyleSheet, View } from 'react-native';

import { Radii, Spacing, useTheme } from '../../theme';

interface ProgressIndicatorProps {
  total: number;
  currentIndex: number;
  mode?: 'themed' | 'editorial';
}

export const ProgressIndicator: React.FC<ProgressIndicatorProps> = ({
  total,
  currentIndex,
  mode = 'editorial',
}) => {
  const { theme, editorialTheme } = useTheme();
  const active = mode === 'editorial' ? editorialTheme : theme;

  return (
    <View style={styles.row} accessibilityLabel={`Step ${currentIndex + 1} of ${total}`}>
      {Array.from({ length: total }).map((_, idx) => {
        const isActive = idx === currentIndex;
        const isPast = idx < currentIndex;
        return (
          <View
            key={idx}
            style={[
              styles.segment,
              {
                backgroundColor:
                  isActive || isPast ? active.colors.textPrimary : active.colors.border,
                opacity: isActive ? 1 : isPast ? 0.55 : 0.45,
                flex: isActive ? 1.8 : 1,
              },
            ]}
          />
        );
      })}
    </View>
  );
};

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xxs + 2,
    flex: 1,
  },
  segment: {
    height: 3,
    borderRadius: Radii.pill,
  },
});
