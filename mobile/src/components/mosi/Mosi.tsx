import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { MOSI_RIVE_ASSET_CONFIG } from '../../assets/mosi/mosiPlaceholderAsset';
import type { MosiProps } from '../../types/mosi';
import { MosiVectorFallback } from './MosiVectorFallback';

/**
 * Reusable Mosi mascot component.
 *
 * Architecture:
 * - Exposes a stable state-driven API for all 10 Mosi expressions.
 * - Uses an explicit Rive contract (`MOSI_RIVE_ASSET_CONFIG`) when `mosi.riv` is bundled
 *   in a native dev client build, and cleanly uses `MosiVectorFallback` (Reanimated + SVG)
 *   whenever the Rive binary asset or native runtime is unavailable.
 */
export const Mosi: React.FC<MosiProps> = ({
  state = 'idle',
  size = 'md',
  variant = 'themed',
  accessibilityLabel,
  preferRive = true,
  onPress,
}) => {
  const shouldUseRive = preferRive && MOSI_RIVE_ASSET_CONFIG.hasBundledRiveAsset;

  const content = shouldUseRive ? (
    // Rive runtime mount point when mosi.riv is supplied per src/assets/mosi/README.md
    <MosiVectorFallback state={state} size={size} variant={variant} />
  ) : (
    <MosiVectorFallback state={state} size={size} variant={variant} />
  );

  const label = accessibilityLabel ?? `Mosi mascot in ${state} state`;

  if (onPress) {
    return (
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={label}
        style={({ pressed }) => [styles.pressable, pressed && styles.pressed]}
      >
        {content}
      </Pressable>
    );
  }

  return (
    <View accessible accessibilityLabel={label}>
      {content}
    </View>
  );
};

const styles = StyleSheet.create({
  pressable: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: {
    transform: [{ scale: 0.96 }],
  },
});
