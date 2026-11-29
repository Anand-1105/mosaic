import React, { useEffect } from 'react';
import { AccessibilityInfo, StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  cancelAnimation,
  useAnimatedProps,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Circle, Ellipse, Path } from 'react-native-svg';

import { Motion, useTheme } from '../../theme';
import type { MosiSize, MosiState } from '../../types/mosi';

const AnimatedPath = Animated.createAnimatedComponent(Path);
const AnimatedEllipse = Animated.createAnimatedComponent(Ellipse);
const AnimatedCircle = Animated.createAnimatedComponent(Circle);

const SIZE_MAP: Record<MosiSize, number> = {
  xs: 44,
  sm: 64,
  md: 96,
  lg: 132,
  xl: 168,
};

interface MosiVectorFallbackProps {
  state: MosiState;
  size: MosiSize;
  variant: 'editorial' | 'themed';
}

/**
 * Temporary interactive vector implementation of Mosi (water droplet + leaf silhouette)
 * supporting all 10 behavioral states with Reanimated physics until a production .riv asset is supplied.
 */
export const MosiVectorFallback: React.FC<MosiVectorFallbackProps> = ({
  state,
  size,
  variant,
}) => {
  const { theme, editorialTheme } = useTheme();
  const activePalette = variant === 'editorial' ? editorialTheme : theme;
  const px = SIZE_MAP[size];

  const floatY = useSharedValue(0);
  const tiltDeg = useSharedValue(0);
  const scaleX = useSharedValue(1);
  const scaleY = useSharedValue(1);
  const eyeScaleY = useSharedValue(1);
  const eyeOffsetX = useSharedValue(0);
  const leafAngle = useSharedValue(0);
  const scanPulse = useSharedValue(0);
  const sparkleOpacity = useSharedValue(0);

  useEffect(() => {
    let mounted = true;
    let blinkTimeout: ReturnType<typeof setTimeout> | null = null;

    const setupAnimations = async () => {
      const reduced = await AccessibilityInfo.isReduceMotionEnabled().catch(() => false);
      if (!mounted) return;

      cancelAnimation(floatY);
      cancelAnimation(tiltDeg);
      cancelAnimation(scaleX);
      cancelAnimation(scaleY);
      cancelAnimation(leafAngle);
      cancelAnimation(scanPulse);
      cancelAnimation(sparkleOpacity);

      if (reduced) {
        floatY.value = 0;
        tiltDeg.value = 0;
        scaleX.value = 1;
        scaleY.value = 1;
        eyeScaleY.value = 1;
        eyeOffsetX.value = 0;
        leafAngle.value = 0;
        scanPulse.value = 0;
        sparkleOpacity.value = state === 'celebrating' ? 1 : 0;
        return;
      }

      // Natural blink loop
      const scheduleBlink = () => {
        if (!mounted) return;
        blinkTimeout = setTimeout(() => {
          eyeScaleY.value = withSequence(
            withTiming(0.12, { duration: 80 }),
            withTiming(1, { duration: 120 }),
          );
          scheduleBlink();
        }, 3200);
      };
      scheduleBlink();

      switch (state) {
        case 'greeting':
        case 'waving': {
          floatY.value = withRepeat(
            withSequence(
              withTiming(-5, { duration: 750, easing: Easing.inOut(Easing.sin) }),
              withTiming(0, { duration: 750, easing: Easing.inOut(Easing.sin) }),
            ),
            -1,
            true,
          );
          tiltDeg.value = withRepeat(
            withSequence(
              withTiming(-6, { duration: 420 }),
              withTiming(6, { duration: 420 }),
              withTiming(0, { duration: 420 }),
            ),
            -1,
            false,
          );
          leafAngle.value = withRepeat(
            withSequence(withTiming(10, { duration: 400 }), withTiming(-6, { duration: 400 })),
            -1,
            true,
          );
          eyeOffsetX.value = withTiming(0, { duration: 250 });
          sparkleOpacity.value = withTiming(0, { duration: 200 });
          scanPulse.value = withTiming(0, { duration: 200 });
          break;
        }
        case 'thinking': {
          floatY.value = withRepeat(
            withSequence(
              withTiming(-3, { duration: 1100, easing: Easing.inOut(Easing.quad) }),
              withTiming(2, { duration: 1100, easing: Easing.inOut(Easing.quad) }),
            ),
            -1,
            true,
          );
          tiltDeg.value = withSpring(-7, Motion.springGentle);
          eyeOffsetX.value = withRepeat(
            withSequence(
              withTiming(2.4, { duration: 900 }),
              withDelay(400, withTiming(-1.8, { duration: 900 })),
            ),
            -1,
            true,
          );
          leafAngle.value = withRepeat(
            withSequence(withTiming(-8, { duration: 1000 }), withTiming(2, { duration: 1000 })),
            -1,
            true,
          );
          sparkleOpacity.value = withTiming(0, { duration: 200 });
          scanPulse.value = withTiming(0, { duration: 200 });
          break;
        }
        case 'listening': {
          floatY.value = withTiming(-2, { duration: 300 });
          tiltDeg.value = withSpring(5, Motion.springGentle);
          scaleX.value = withRepeat(
            withSequence(withTiming(1.03, { duration: 600 }), withTiming(0.98, { duration: 600 })),
            -1,
            true,
          );
          scaleY.value = withRepeat(
            withSequence(withTiming(0.98, { duration: 600 }), withTiming(1.03, { duration: 600 })),
            -1,
            true,
          );
          eyeOffsetX.value = withTiming(1.2, { duration: 250 });
          leafAngle.value = withTiming(5, { duration: 300 });
          sparkleOpacity.value = withTiming(0, { duration: 200 });
          scanPulse.value = withTiming(0, { duration: 200 });
          break;
        }
        case 'responding': {
          floatY.value = withRepeat(
            withSequence(withTiming(-4, { duration: 380 }), withTiming(0, { duration: 380 })),
            -1,
            true,
          );
          scaleY.value = withRepeat(
            withSequence(withTiming(1.04, { duration: 320 }), withTiming(0.97, { duration: 320 })),
            -1,
            true,
          );
          tiltDeg.value = withSpring(0, Motion.springGentle);
          eyeOffsetX.value = withTiming(0, { duration: 200 });
          sparkleOpacity.value = withTiming(0, { duration: 200 });
          scanPulse.value = withTiming(0, { duration: 200 });
          break;
        }
        case 'celebrating': {
          floatY.value = withRepeat(
            withSequence(
              withSpring(-10, Motion.springSnappy),
              withSpring(0, Motion.springGentle),
            ),
            -1,
            false,
          );
          scaleX.value = withRepeat(
            withSequence(withTiming(1.07, { duration: 260 }), withTiming(0.95, { duration: 260 })),
            -1,
            true,
          );
          scaleY.value = withRepeat(
            withSequence(withTiming(0.94, { duration: 260 }), withTiming(1.08, { duration: 260 })),
            -1,
            true,
          );
          tiltDeg.value = withRepeat(
            withSequence(withTiming(-5, { duration: 280 }), withTiming(5, { duration: 280 })),
            -1,
            true,
          );
          sparkleOpacity.value = withRepeat(
            withSequence(withTiming(1, { duration: 400 }), withTiming(0.35, { duration: 400 })),
            -1,
            true,
          );
          scanPulse.value = withTiming(0, { duration: 200 });
          break;
        }
        case 'scanning': {
          floatY.value = withRepeat(
            withSequence(withTiming(-2, { duration: 800 }), withTiming(2, { duration: 800 })),
            -1,
            true,
          );
          tiltDeg.value = withSpring(0, Motion.springGentle);
          eyeOffsetX.value = withRepeat(
            withSequence(withTiming(-2.8, { duration: 550 }), withTiming(2.8, { duration: 550 })),
            -1,
            true,
          );
          scanPulse.value = withRepeat(
            withSequence(withTiming(1, { duration: 850 }), withTiming(0.2, { duration: 850 })),
            -1,
            true,
          );
          sparkleOpacity.value = withTiming(0, { duration: 200 });
          break;
        }
        case 'confused': {
          floatY.value = withTiming(1, { duration: 300 });
          tiltDeg.value = withSpring(-11, Motion.springGentle);
          eyeOffsetX.value = withTiming(-1.5, { duration: 250 });
          leafAngle.value = withSpring(-10, Motion.springGentle);
          sparkleOpacity.value = withTiming(0, { duration: 200 });
          scanPulse.value = withTiming(0, { duration: 200 });
          break;
        }
        case 'encouraging': {
          floatY.value = withRepeat(
            withSequence(withTiming(-5, { duration: 650 }), withTiming(0, { duration: 650 })),
            -1,
            true,
          );
          tiltDeg.value = withSpring(4, Motion.springGentle);
          scaleX.value = withSpring(1.02, Motion.springGentle);
          scaleY.value = withSpring(1.02, Motion.springGentle);
          leafAngle.value = withRepeat(
            withSequence(withTiming(6, { duration: 700 }), withTiming(-2, { duration: 700 })),
            -1,
            true,
          );
          sparkleOpacity.value = withTiming(0.6, { duration: 350 });
          scanPulse.value = withTiming(0, { duration: 200 });
          break;
        }
        case 'idle':
        default: {
          floatY.value = withRepeat(
            withSequence(
              withTiming(-4, { duration: 1500, easing: Easing.inOut(Easing.sin) }),
              withTiming(2, { duration: 1500, easing: Easing.inOut(Easing.sin) }),
            ),
            -1,
            true,
          );
          tiltDeg.value = withSpring(0, Motion.springGentle);
          scaleX.value = withSpring(1, Motion.springGentle);
          scaleY.value = withSpring(1, Motion.springGentle);
          eyeOffsetX.value = withTiming(0, { duration: 300 });
          leafAngle.value = withRepeat(
            withSequence(withTiming(3, { duration: 1600 }), withTiming(-3, { duration: 1600 })),
            -1,
            true,
          );
          sparkleOpacity.value = withTiming(0, { duration: 250 });
          scanPulse.value = withTiming(0, { duration: 250 });
          break;
        }
      }
    };

    void setupAnimations();

    return () => {
      mounted = false;
      if (blinkTimeout) clearTimeout(blinkTimeout);
    };
  }, [
    eyeOffsetX,
    eyeScaleY,
    floatY,
    leafAngle,
    scanPulse,
    scaleX,
    scaleY,
    sparkleOpacity,
    state,
    tiltDeg,
  ]);

  const containerStyle = useAnimatedStyle(() => ({
    transform: [
      { translateY: floatY.value },
      { rotate: `${tiltDeg.value}deg` },
      { scaleX: scaleX.value },
      { scaleY: scaleY.value },
    ],
  }));

  const leftEyeProps = useAnimatedProps(() => ({
    cx: 41 + eyeOffsetX.value,
    ry: Math.max(0.8, (state === 'celebrating' ? 3.2 : 4.2) * eyeScaleY.value),
  }));

  const rightEyeProps = useAnimatedProps(() => ({
    cx: 59 + eyeOffsetX.value,
    ry: Math.max(0.8, (state === 'confused' ? 3.1 : state === 'celebrating' ? 3.2 : 4.2) * eyeScaleY.value),
  }));

  const leafProps = useAnimatedProps(() => {
    const lean = leafAngle.value * 0.25;
    return {
      d: `M50 18 C${50 + lean} 9, ${62 + lean} 6, ${66 + lean} 13 C${60 + lean} 19, ${54 + lean} 19, 50 18 Z`,
    };
  });

  const scanRingProps = useAnimatedProps(() => ({
    opacity: scanPulse.value * 0.55,
    r: 39 + scanPulse.value * 4,
  }));

  const sparkleProps = useAnimatedProps(() => ({
    opacity: sparkleOpacity.value,
  }));

  const mouthPath = (() => {
    switch (state) {
      case 'celebrating':
      case 'greeting':
        return 'M43 58 Q50 65 57 58';
      case 'confused':
        return 'M45 60 Q50 58 55 60';
      case 'thinking':
        return 'M46 59 Q50 59 54 58';
      case 'encouraging':
      case 'responding':
        return 'M44 58 Q50 63 56 58';
      case 'scanning':
        return 'M46 59 L54 59';
      default:
        return 'M45 58 Q50 62 55 58';
    }
  })();

  return (
    <View style={[styles.wrapper, { width: px, height: px }]}>
      <Animated.View style={[styles.svgContainer, containerStyle]}>
        <Svg width={px} height={px} viewBox="0 0 100 100">
          {/* Scanning aura ring */}
          <AnimatedCircle
            cx="50"
            cy="55"
            r="41"
            fill="none"
            stroke={activePalette.colors.mosiHighlight}
            strokeWidth="2"
            strokeDasharray="6 4"
            animatedProps={scanRingProps}
          />

          {/* Celebration sparkles */}
          <AnimatedPath
            d="M19 28 L21 22 L23 28 L29 30 L23 32 L21 38 L19 32 L13 30 Z"
            fill={activePalette.colors.mosiHighlight}
            animatedProps={sparkleProps}
          />
          <AnimatedPath
            d="M80 24 L81.5 19 L83 24 L88 25.5 L83 27 L81.5 32 L80 27 L75 25.5 Z"
            fill={activePalette.colors.mosiHighlight}
            animatedProps={sparkleProps}
          />

          {/* Leaf sprout crown */}
          <AnimatedPath
            fill={activePalette.colors.mosiHighlight}
            animatedProps={leafProps}
          />

          {/* Organic droplet body */}
          <Path
            d="M50 16 C64 29, 78 45, 78 63 C78 79, 65.5 90, 50 90 C34.5 90, 22 79, 22 63 C22 45, 36 29, 50 16 Z"
            fill={activePalette.colors.mosiBody}
          />

          {/* Subtle liquid highlight crescent */}
          <Path
            d="M34 45 C31 53, 31 63, 35 71"
            stroke={activePalette.colors.mosiHighlight}
            strokeWidth="2.6"
            strokeLinecap="round"
            fill="none"
            opacity={0.45}
          />

          {/* Soft cheeks for warm expressions */}
          {(state === 'greeting' || state === 'celebrating' || state === 'encouraging') && (
            <>
              <Circle cx="34" cy="56" r="3.4" fill={activePalette.colors.mosiCheek} opacity={0.45} />
              <Circle cx="66" cy="56" r="3.4" fill={activePalette.colors.mosiCheek} opacity={0.45} />
            </>
          )}

          {/* Expressive eyes */}
          <AnimatedEllipse
            cx="41"
            cy="49"
            rx="3.3"
            ry="4.2"
            fill={activePalette.colors.mosiEye}
            animatedProps={leftEyeProps}
          />
          <AnimatedEllipse
            cx="59"
            cy="49"
            rx="3.3"
            ry="4.2"
            fill={activePalette.colors.mosiEye}
            animatedProps={rightEyeProps}
          />

          {/* Minimal friendly mouth */}
          <Path
            d={mouthPath}
            stroke={activePalette.colors.mosiEye}
            strokeWidth="2.4"
            strokeLinecap="round"
            fill="none"
          />
        </Svg>
      </Animated.View>
    </View>
  );
};

const styles = StyleSheet.create({
  wrapper: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  svgContainer: {
    alignItems: 'center',
    justifyContent: 'center',
  },
});
