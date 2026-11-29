import React, { createContext, useCallback, useContext, useMemo, useRef } from 'react';
import { AccessibilityInfo, StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, {
  Easing,
  runOnJS,
  useAnimatedProps,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';

import { Motion } from '../theme';

const AnimatedPath = Animated.createAnimatedComponent(Path);

export interface LiquidTransitionOptions {
  /** Normalized horizontal origin (0..1), defaults to center (0.5). */
  originXRatio?: number;
  /** Normalized vertical origin (0..1) near Mosi's position, defaults to 0.24. */
  originYRatio?: number;
  /** Fill color of the expanding organic liquid droplet. */
  blobColor?: string;
  /** Total transition duration in ms (700-1000ms recommended). */
  durationMs?: number;
  /** Called at the midpoint when the liquid completely covers the screen so content swaps seamlessly. */
  onMidpoint: () => void;
}

interface LiquidTransitionContextValue {
  triggerLiquidTransition: (options: LiquidTransitionOptions) => void;
}

const LiquidTransitionContext = createContext<LiquidTransitionContextValue | null>(null);

export function useLiquidTransition(): LiquidTransitionContextValue {
  const ctx = useContext(LiquidTransitionContext);
  if (!ctx) {
    throw new Error('useLiquidTransition must be used within a LiquidTransitionProvider');
  }
  return ctx;
}

/**
 * Generates an organic multi-lobe closed cubic-Bezier path around (cx, cy) on the UI thread.
 * Uses smooth harmonic wobble that peaks mid-expansion so the shape feels like rising viscous liquid.
 */
function buildOrganicLiquidPath(
  cx: number,
  cy: number,
  baseRadius: number,
  wobbleAmplitude: number,
  phase: number,
): string {
  'worklet';
  const pointsCount = 12;
  const ptsX: number[] = [];
  const ptsY: number[] = [];

  for (let i = 0; i < pointsCount; i++) {
    const angle = (i / pointsCount) * Math.PI * 2;
    const harmonic1 = Math.sin(angle * 3 + phase) * 0.55;
    const harmonic2 = Math.cos(angle * 2 - phase * 1.4) * 0.45;
    const verticalStretch = Math.sin(angle) < 0 ? 1.08 : 0.96; // subtle upward droplet tear
    const r = Math.max(0.5, baseRadius * verticalStretch + wobbleAmplitude * (harmonic1 + harmonic2));
    ptsX.push(cx + Math.cos(angle) * r);
    ptsY.push(cy + Math.sin(angle) * r);
  }

  // Convert closed point loop into smooth Catmull-Rom -> cubic Bezier segments
  let d = `M ${ptsX[0].toFixed(1)} ${ptsY[0].toFixed(1)}`;
  for (let i = 0; i < pointsCount; i++) {
    const p0x = ptsX[(i - 1 + pointsCount) % pointsCount];
    const p0y = ptsY[(i - 1 + pointsCount) % pointsCount];
    const p1x = ptsX[i];
    const p1y = ptsY[i];
    const p2x = ptsX[(i + 1) % pointsCount];
    const p2y = ptsY[(i + 1) % pointsCount];
    const p3x = ptsX[(i + 2) % pointsCount];
    const p3y = ptsY[(i + 2) % pointsCount];

    const c1x = p1x + (p2x - p0x) / 6;
    const c1y = p1y + (p2y - p0y) / 6;
    const c2x = p2x - (p3x - p1x) / 6;
    const c2y = p2y - (p3y - p1y) / 6;

    d += ` C ${c1x.toFixed(1)} ${c1y.toFixed(1)}, ${c2x.toFixed(1)} ${c2y.toFixed(1)}, ${p2x.toFixed(1)} ${p2y.toFixed(1)}`;
  }
  d += ' Z';
  return d;
}

export const LiquidTransitionProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { width, height } = useWindowDimensions();
  const isAnimatingRef = useRef(false);
  const midpointCallbackRef = useRef<(() => void) | null>(null);

  const progress = useSharedValue(0); // 0 -> 1 expand, 1 -> 2 dissolve
  const originX = useSharedValue(width * 0.5);
  const originY = useSharedValue(height * 0.24);
  const blobOpacity = useSharedValue(0);
  const fillColor = useSharedValue('#111111');

  const maxRadius = Math.hypot(width, height) * 1.15;

  const invokeMidpoint = useCallback(() => {
    const cb = midpointCallbackRef.current;
    midpointCallbackRef.current = null;
    if (cb) cb();
  }, []);

  const markComplete = useCallback(() => {
    isAnimatingRef.current = false;
  }, []);

  const triggerLiquidTransition = useCallback(
    (options: LiquidTransitionOptions) => {
      if (isAnimatingRef.current) return;
      isAnimatingRef.current = true;
      midpointCallbackRef.current = options.onMidpoint;

      const totalDuration = Math.max(700, options.durationMs ?? Motion.liquidTransitionMs);
      const expandDuration = Math.round(totalDuration * 0.58);
      const dissolveDuration = totalDuration - expandDuration;

      const startTransition = async () => {
        const reduced = await AccessibilityInfo.isReduceMotionEnabled().catch(() => false);
        if (reduced) {
          invokeMidpoint();
          markComplete();
          return;
        }

        originX.value = width * (options.originXRatio ?? 0.5);
        originY.value = height * (options.originYRatio ?? 0.24);
        fillColor.value = options.blobColor ?? '#111111';
        progress.value = 0;
        blobOpacity.value = 1;

        // 1. Bubble rises slightly from Mosi and swells organically to screen edges
        progress.value = withSequence(
          withTiming(
            1,
            {
              duration: expandDuration,
              easing: Easing.bezier(0.32, 0.04, 0.22, 1),
            },
            (finished) => {
              if (finished) {
                runOnJS(invokeMidpoint)();
              }
            },
          ),
          withDelay(
            35,
            withTiming(
              2,
              {
                duration: dissolveDuration,
                easing: Easing.out(Easing.cubic),
              },
              (finished) => {
                if (finished) {
                  blobOpacity.value = 0;
                  runOnJS(markComplete)();
                }
              },
            ),
          ),
        );
      };

      void startTransition();
    },
    [blobOpacity, fillColor, height, invokeMidpoint, markComplete, originX, originY, progress, width],
  );

  const animatedPathProps = useAnimatedProps(() => {
    const p = progress.value;
    if (p <= 0.001) {
      return { d: 'M 0 0 Z', fill: fillColor.value };
    }

    if (p <= 1) {
      // Phase 1: Bubble rises slightly (y shifts upward first) then expands organically
      const riseOffset = Math.sin(p * Math.PI) * -28;
      const easedRadius = Math.pow(p, 1.45) * maxRadius;
      // Wobble peaks mid-flight (sin(p * PI)) and smooths as it fills the screen
      const wobble = Math.sin(p * Math.PI) * Math.min(44, maxRadius * 0.065);
      const phase = p * 5.2;
      return {
        d: buildOrganicLiquidPath(
          originX.value,
          originY.value + riseOffset,
          Math.max(10, easedRadius),
          wobble,
          phase,
        ),
        fill: fillColor.value,
      };
    }

    // Phase 2: Liquid recedes & dissolves softly into the newly revealed screen
    const dissolveT = p - 1;
    const radius = maxRadius * (1 + dissolveT * 0.08);
    return {
      d: buildOrganicLiquidPath(originX.value, originY.value, radius, 12 * (1 - dissolveT), 5.2 + dissolveT),
      fill: fillColor.value,
    };
  });

  const overlayStyle = useAnimatedStyle(() => {
    const p = progress.value;
    const dissolveOpacity = p > 1 ? Math.max(0, 1 - (p - 1)) : 1;
    return {
      opacity: blobOpacity.value * dissolveOpacity,
    };
  });

  const contextValue = useMemo<LiquidTransitionContextValue>(
    () => ({ triggerLiquidTransition }),
    [triggerLiquidTransition],
  );

  return (
    <LiquidTransitionContext.Provider value={contextValue}>
      <View style={styles.root}>
        {children}
        <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, overlayStyle]}>
          <Svg width={width} height={height} style={StyleSheet.absoluteFill}>
            <AnimatedPath animatedProps={animatedPathProps} />
          </Svg>
        </Animated.View>
      </View>
    </LiquidTransitionContext.Provider>
  );
};

interface LiquidRevealProps {
  children: React.ReactNode;
  delayMs?: number;
  durationMs?: number;
  /** Change this key when step changes to replay the subtle staggered entrance. */
  triggerKey: string;
}

/**
 * Staggered entrance reveal for headings and supporting text (300-450ms) paired with LiquidTransition.
 */
export const LiquidReveal: React.FC<LiquidRevealProps> = ({
  children,
  delayMs = 0,
  durationMs = Motion.textRevealMs,
  triggerKey,
}) => {
  const opacity = useSharedValue(0);
  const translateY = useSharedValue(14);

  React.useEffect(() => {
    let active = true;
    const animate = async () => {
      const reduced = await AccessibilityInfo.isReduceMotionEnabled().catch(() => false);
      if (!active) return;

      if (reduced) {
        opacity.value = 1;
        translateY.value = 0;
        return;
      }

      opacity.value = 0;
      translateY.value = 14;
      opacity.value = withDelay(
        delayMs,
        withTiming(1, { duration: durationMs, easing: Easing.out(Easing.cubic) }),
      );
      translateY.value = withDelay(
        delayMs,
        withTiming(0, { duration: durationMs, easing: Easing.out(Easing.cubic) }),
      );
    };

    void animate();
    return () => {
      active = false;
    };
  }, [delayMs, durationMs, opacity, translateY, triggerKey]);

  const style = useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [{ translateY: translateY.value }],
  }));

  return <Animated.View style={style}>{children}</Animated.View>;
};

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
});
