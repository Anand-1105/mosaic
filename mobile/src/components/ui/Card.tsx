import React from 'react';
import { StyleSheet, View, type ViewProps } from 'react-native';

import { Radii, Shadows, Spacing, useTheme } from '../../theme';

export interface CardProps extends ViewProps {
  mode?: 'themed' | 'editorial';
  elevated?: boolean;
  padded?: boolean;
}

export const Card: React.FC<CardProps> = ({
  mode = 'themed',
  elevated = false,
  padded = true,
  style,
  children,
  ...rest
}) => {
  const { theme, editorialTheme } = useTheme();
  const active = mode === 'editorial' ? editorialTheme : theme;

  return (
    <View
      style={[
        styles.card,
        {
          backgroundColor: elevated ? active.colors.surfaceElevated : active.colors.surface,
          borderColor: active.colors.borderSubtle,
          shadowColor: active.colors.shadow,
          padding: padded ? Spacing.md : 0,
        },
        elevated && Shadows.card,
        !elevated && Shadows.subtle,
        style,
      ]}
      {...rest}
    >
      {children}
    </View>
  );
};

const styles = StyleSheet.create({
  card: {
    borderRadius: Radii.lg,
    borderWidth: 1,
  },
});
