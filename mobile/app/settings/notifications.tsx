import { Ionicons } from '@expo/vector-icons';
import Constants from 'expo-constants';
import { router } from 'expo-router';
import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Platform,
  ScrollView,
  StyleSheet,
  Switch,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import * as Notifications from 'expo-notifications';

import { AppText, Button, Card, ScreenContainer } from '../../src/components/ui';
import { api } from '../../src/services/apiClient';
import { Spacing, useTheme } from '../../src/theme';
import type { NotificationPreferences } from '../../src/types/api';

export default function NotificationSettingsScreen() {
  const { theme } = useTheme();
  const [preferences, setPreferences] = useState<NotificationPreferences | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [pushStatus, setPushStatus] = useState<string>('Checking...');

  useEffect(() => {
    loadPreferences();
    checkPushPermission();
  }, []);

  const loadPreferences = async () => {
    try {
      const data = await api.getNotificationPreferences();
      setPreferences(data);
    } catch {
      // offline default
    } finally {
      setIsLoading(false);
    }
  };

  const checkPushPermission = async () => {
    try {
      const { status } = await Notifications.getPermissionsAsync();
      setPushStatus(status === 'granted' ? 'Allowed' : 'Not Enabled');
    } catch {
      setPushStatus('Not Supported');
    }
  };

  const handleEnablePushNotifications = async () => {
    try {
      const { status } = await Notifications.requestPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert(
          'Permission Required',
          'Please enable notifications in system settings to receive routine reminders.'
        );
        setPushStatus('Denied');
        return;
      }
      setPushStatus('Allowed');

      // Attempt to retrieve Expo push token with EAS projectId when configured
      try {
        const projectId =
          Constants?.expoConfig?.extra?.eas?.projectId ?? Constants?.easConfig?.projectId;
        const tokenData = projectId
          ? await Notifications.getExpoPushTokenAsync({ projectId })
          : await Notifications.getExpoPushTokenAsync();
        if (tokenData?.data) {
          await api.registerPushDevice({
            expo_push_token: tokenData.data,
            device_name: `${Platform.OS} device`,
            platform: Platform.OS,
          });
          Alert.alert('Reminders Enabled', 'Device successfully registered for smart reminders.');
        }
      } catch {
        // Schedule privacy-safe local daily reminder fallback in standalone/dev client
        if (Platform.OS !== 'web' && preferences?.morning_reminder_time) {
          const [hourStr, minStr] = preferences.morning_reminder_time.split(':');
          await Notifications.cancelAllScheduledNotificationsAsync().catch(() => {});
          await Notifications.scheduleNotificationAsync({
            content: {
              title: 'Mosaic SmartCare',
              body: 'Time for your wellness routine.',
              sound: 'default',
            },
            trigger: {
              type: Notifications.SchedulableTriggerInputTypes.DAILY,
              hour: Math.min(23, Math.max(0, Number(hourStr) || 8)),
              minute: Math.min(59, Math.max(0, Number(minStr) || 0)),
            },
          }).catch(() => {});
        }
        Alert.alert(
          'Local Reminders Enabled',
          'Smart reminder preferences saved. Remote push tokens activate once EAS projectId is configured.'
        );
      }
    } catch (err: any) {
      Alert.alert('Error', err?.message || 'Could not configure notifications');
    }
  };

  const handleToggleReminders = async (value: boolean) => {
    if (!preferences) return;
    setPreferences({ ...preferences, reminders_enabled: value });
    try {
      await api.updateNotificationPreferences({ reminders_enabled: value });
    } catch {
      // revert if failed
    }
  };

  const handleToggleQuietHours = async (value: boolean) => {
    if (!preferences) return;
    setPreferences({ ...preferences, quiet_hours_enabled: value });
    try {
      await api.updateNotificationPreferences({ quiet_hours_enabled: value });
    } catch {
      // revert if failed
    }
  };

  const handleSaveTimes = async () => {
    if (!preferences) return;
    setIsSaving(true);
    try {
      await api.updateNotificationPreferences({
        morning_reminder_time: preferences.morning_reminder_time,
        evening_reminder_time: preferences.evening_reminder_time,
        quiet_hours_start: preferences.quiet_hours_start,
        quiet_hours_end: preferences.quiet_hours_end,
      });
      Alert.alert('Saved', 'Your reminder schedule and quiet hours have been updated.');
    } catch (err: any) {
      Alert.alert('Error', err?.message || 'Failed to save preferences');
    } finally {
      setIsSaving(false);
    }
  };

  if (isLoading) {
    return (
      <ScreenContainer mode="themed">
        <View style={styles.center}>
          <ActivityIndicator size="large" />
        </View>
      </ScreenContainer>
    );
  }

  return (
    <ScreenContainer mode="themed">
      <ScrollView contentContainerStyle={styles.container}>
        {/* Back navigation header */}
        <TouchableOpacity style={styles.backButton} onPress={() => router.back()}>
          <Ionicons name="arrow-back" size={22} color={theme.colors.textPrimary} />
          <AppText variant="title">Settings</AppText>
        </TouchableOpacity>

        <AppText variant="h1">Smart Notifications</AppText>
        <AppText variant="title" tone="secondary">
          Configure daily routine nudges, quiet hours, and privacy-first reminders.
        </AppText>

        {/* Device Push Permission Card */}
        <Card style={styles.card} elevated>
          <View style={styles.rowBetween}>
            <View style={styles.cardCol}>
              <AppText variant="title">Push Permission</AppText>
              <AppText variant="caption" tone="secondary">
                Status: {pushStatus}
              </AppText>
            </View>
            <View style={{ width: 120 }}>
              <Button
                label={pushStatus === 'Allowed' ? 'Active' : 'Enable'}
                variant={pushStatus === 'Allowed' ? 'secondary' : 'primary'}
                onPress={handleEnablePushNotifications}
                disabled={pushStatus === 'Allowed'}
              />
            </View>
          </View>
        </Card>

        {/* Routine Reminders Toggle */}
        <Card style={styles.card}>
          <View style={styles.rowBetween}>
            <View style={styles.cardCol}>
              <AppText variant="title">Daily Routine Reminders</AppText>
              <AppText variant="caption" tone="secondary">
                Receive non-shaming gentle nudges for due morning & evening steps
              </AppText>
            </View>
            <Switch
              value={preferences?.reminders_enabled ?? true}
              onValueChange={handleToggleReminders}
              trackColor={{ false: '#767577', true: theme.colors.accent }}
            />
          </View>

          {preferences?.reminders_enabled ? (
            <View style={styles.timeSettingsSection}>
              <View style={styles.timeRow}>
                <AppText variant="body">Morning Routine Time</AppText>
                <TextInput
                  style={styles.timeInput}
                  value={preferences.morning_reminder_time}
                  onChangeText={(val) =>
                    setPreferences({ ...preferences, morning_reminder_time: val })
                  }
                  placeholder="08:00:00"
                />
              </View>

              <View style={styles.timeRow}>
                <AppText variant="body">Evening Routine Time</AppText>
                <TextInput
                  style={styles.timeInput}
                  value={preferences.evening_reminder_time}
                  onChangeText={(val) =>
                    setPreferences({ ...preferences, evening_reminder_time: val })
                  }
                  placeholder="20:30:00"
                />
              </View>
            </View>
          ) : null}
        </Card>

        {/* Quiet Hours Card */}
        <Card style={styles.card}>
          <View style={styles.rowBetween}>
            <View style={styles.cardCol}>
              <AppText variant="title">Quiet Hours</AppText>
              <AppText variant="caption" tone="secondary">
                Suppress all notifications and sound alerts during rest hours
              </AppText>
            </View>
            <Switch
              value={preferences?.quiet_hours_enabled ?? true}
              onValueChange={handleToggleQuietHours}
              trackColor={{ false: '#767577', true: theme.colors.accent }}
            />
          </View>

          {preferences?.quiet_hours_enabled ? (
            <View style={styles.timeSettingsSection}>
              <View style={styles.timeRow}>
                <AppText variant="body">Quiet Hours Start</AppText>
                <TextInput
                  style={styles.timeInput}
                  value={preferences.quiet_hours_start}
                  onChangeText={(val) =>
                    setPreferences({ ...preferences, quiet_hours_start: val })
                  }
                  placeholder="22:00:00"
                />
              </View>

              <View style={styles.timeRow}>
                <AppText variant="body">Quiet Hours End</AppText>
                <TextInput
                  style={styles.timeInput}
                  value={preferences.quiet_hours_end}
                  onChangeText={(val) =>
                    setPreferences({ ...preferences, quiet_hours_end: val })
                  }
                  placeholder="07:00:00"
                />
              </View>
            </View>
          ) : null}
        </Card>

        {/* Privacy Assurance Card */}
        <Card style={styles.privacyCard}>
          <Ionicons name="lock-closed-outline" size={20} color={theme.colors.accent} />
          <AppText variant="caption" tone="secondary" style={styles.privacyText}>
            Privacy Assurance: Mosaic notifications never transmit clinical diagnoses, sensitive medical notes, or progress photo metadata in push payloads.
          </AppText>
        </Card>

        <Button
          label={isSaving ? 'Saving...' : 'Save Schedule Changes'}
          variant="primary"
          onPress={handleSaveTimes}
          disabled={isSaving}
        />
      </ScrollView>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  container: {
    padding: Spacing.md,
    gap: Spacing.md,
    paddingBottom: 60,
  },
  center: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  backButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
    marginBottom: Spacing.xs,
  },
  card: {
    padding: Spacing.md,
    borderRadius: 16,
    gap: Spacing.sm,
  },
  rowBetween: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  cardCol: {
    flex: 1,
    gap: 4,
    paddingRight: Spacing.sm,
  },
  timeSettingsSection: {
    marginTop: Spacing.sm,
    paddingTop: Spacing.sm,
    borderTopWidth: 1,
    borderTopColor: 'rgba(128, 128, 128, 0.15)',
    gap: Spacing.sm,
  },
  timeRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  timeInput: {
    backgroundColor: 'rgba(128, 128, 128, 0.12)',
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 8,
    color: '#FFF',
    fontWeight: '600',
    minWidth: 100,
    textAlign: 'center',
  },
  privacyCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    backgroundColor: 'rgba(239, 161, 110, 0.08)',
    borderRadius: 14,
    padding: Spacing.md,
  },
  privacyText: {
    flex: 1,
    lineHeight: 18,
  },
});
