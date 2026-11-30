import { Ionicons } from '@expo/vector-icons';
import { Tabs, router } from 'expo-router';
import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Mosi } from '../../src/components/mosi';
import { Radii, Shadows, Spacing, useTheme } from '../../src/theme';

export default function MainTabsLayout() {
  const { theme } = useTheme();

  return (
    <View style={styles.root}>
      <Tabs
        screenOptions={{
          headerShown: false,
          tabBarStyle: {
            backgroundColor: theme.colors.navigation,
            borderTopColor: theme.colors.borderSubtle,
            borderTopWidth: 0,
            height: 68,
            paddingTop: 8,
            paddingBottom: 10,
          },
          tabBarActiveTintColor: theme.colors.tabActiveForeground,
          tabBarInactiveTintColor: theme.colors.tabInactiveForeground,
          tabBarLabelStyle: {
            fontSize: 11,
            fontWeight: '600',
          },
        }}
      >
        <Tabs.Screen
          name="index"
          options={{
            title: 'Home',
            tabBarIcon: ({ color, size }) => (
              <Ionicons
                name="home-outline"
                size={size}
                color={typeof color === 'string' ? color : theme.colors.navigationInactive}
              />
            ),
          }}
        />
        <Tabs.Screen
          name="discover"
          options={{
            title: 'Discover',
            tabBarIcon: ({ color, size }) => (
              <Ionicons
                name="compass-outline"
                size={size}
                color={typeof color === 'string' ? color : theme.colors.navigationInactive}
              />
            ),
          }}
        />
        <Tabs.Screen
          name="scan"
          options={{
            title: 'Scan',
            tabBarIcon: ({ color, size }) => (
              <Ionicons
                name="scan-outline"
                size={size}
                color={typeof color === 'string' ? color : theme.colors.navigationInactive}
              />
            ),
          }}
        />
        <Tabs.Screen
          name="journey"
          options={{
            title: 'My Journey',
            tabBarIcon: ({ color, size }) => (
              <Ionicons
                name="sparkles-outline"
                size={size}
                color={typeof color === 'string' ? color : theme.colors.navigationInactive}
              />
            ),
          }}
        />
        <Tabs.Screen
          name="profile"
          options={{
            title: 'Profile',
            tabBarIcon: ({ color, size }) => (
              <Ionicons
                name="person-outline"
                size={size}
                color={typeof color === 'string' ? color : theme.colors.navigationInactive}
              />
            ),
          }}
        />
      </Tabs>

      <Pressable
        onPress={() => router.push('/assistant')}
        accessibilityRole="button"
        accessibilityLabel="Open Mosi AI wellness assistant"
        style={({ pressed }) => [
          styles.mosiFab,
          {
            backgroundColor: theme.colors.surfaceElevated,
            borderColor: theme.colors.border,
            shadowColor: theme.colors.shadow,
            transform: [{ scale: pressed ? 0.94 : 1 }],
          },
          Shadows.floating,
        ]}
      >
        <Mosi state="idle" size="xs" variant="themed" />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  mosiFab: {
    position: 'absolute',
    right: Spacing.md,
    bottom: 84,
    width: 58,
    height: 58,
    borderRadius: Radii.pill,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
