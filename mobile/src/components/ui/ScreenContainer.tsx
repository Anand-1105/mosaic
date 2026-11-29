import { StatusBar } from 'expo-status-bar';
import React from 'react';
import { StyleSheet, View, type ViewStyle } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Spacing, useTheme } from '../../theme';

export interface ScreenContainerProps {
  children: React.ReactNode;
  mode?: 'themed' | 'editorial';
  padded?: boolean;
  style?: ViewStyle;
}

export const ScreenContainer: React.FC<ScreenContainerProps> = ({
  children,
  mode = 'themed',
  padded = true,
  style,
}) => {
  const { theme, editorialTheme } = useTheme();
  const active = mode === 'editorial' ? editorialTheme : theme;

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: active.colors.background }]}>
      <StatusBar style={active.statusBarStyle} />
      <View style={[styles.inner, padded && styles.padded, style]}>{children}</View>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safe: {
    flex: 1,
  },
  inner: {
    flex: 1,
  },
  padded: {
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md,
  },
});
