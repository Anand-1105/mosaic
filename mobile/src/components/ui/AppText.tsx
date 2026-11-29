import React from 'react';
import { StyleSheet, Text, type TextProps } from 'react-native';

import { Typography, useTheme } from '../../theme';

export type AppTextVariant =
  | 'hero'
  | 'h1'
  | 'h2'
  | 'h3'
  | 'title'
  | 'body'
  | 'caption'
  | 'micro';

export interface AppTextProps extends TextProps {
  variant?: AppTextVariant;
  tone?: 'primary' | 'secondary' | 'muted' | 'accent' | 'onAccent';
  mode?: 'themed' | 'editorial';
  serif?: boolean;
}

export const AppText: React.FC<AppTextProps> = ({
  variant = 'body',
  tone = 'primary',
  mode = 'themed',
  serif = false,
  style,
  children,
  ...rest
}) => {
  const { theme, editorialTheme } = useTheme();
  const active = mode === 'editorial' ? editorialTheme : theme;

  const colorMap: Record<NonNullable<AppTextProps['tone']>, string> = {
    primary: active.colors.textPrimary,
    secondary: active.colors.textSecondary,
    muted: active.colors.textMuted,
    accent: active.colors.accent,
    onAccent: active.colors.onAccent,
  };

  const fontSize = Typography.sizes[variant];
  const lineHeight = Typography.lineHeights[variant];
  const isHeading = variant === 'hero' || variant === 'h1' || variant === 'h2';

  return (
    <Text
      style={[
        styles.base,
        {
          color: colorMap[tone],
          fontSize,
          lineHeight,
          fontFamily: serif || isHeading ? Typography.fontFamily.display : Typography.fontFamily.sans,
          fontWeight: variant === 'title' ? '600' : variant === 'h3' ? '600' : isHeading ? '500' : '400',
          letterSpacing: isHeading ? -0.4 : 0,
        },
        style,
      ]}
      {...rest}
    >
      {children}
    </Text>
  );
};

const styles = StyleSheet.create({
  base: {
    includeFontPadding: false,
  },
});
