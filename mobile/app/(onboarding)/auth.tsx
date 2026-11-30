import React, { useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';

import { EditorialOnboardingShell } from '../../src/components/onboarding/EditorialOnboardingShell';
import { useOnboardingNavigation } from '../../src/components/onboarding/useOnboardingNavigation';
import { AppText, Button } from '../../src/components/ui';
import { useOnboarding } from '../../src/providers/OnboardingProvider';
import { api } from '../../src/services/apiClient';
import { isSupabaseClientConfigured } from '../../src/services/apiConfig';
import { Radii, Spacing, Typography, useTheme } from '../../src/theme';

type AuthMode = 'register' | 'login' | 'reset';

export default function OnboardingAuthScreen() {
  const { goToStep, goBack } = useOnboardingNavigation();
  const { state, setAuthSession } = useOnboarding();
  const { editorialTheme } = useTheme();

  const [authMode, setAuthMode] = useState<AuthMode>('register');
  const [email, setEmail] = useState(state.userEmail ?? '');
  const [password, setPassword] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const supabaseReady = isSupabaseClientConfigured();

  const validateEmail = (value: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());

  const handleEmailSubmit = async () => {
    if (isSubmitting) return;
    setErrorMessage(null);
    setStatusMessage(null);

    if (!validateEmail(email)) {
      setErrorMessage('Please enter a valid email address.');
      return;
    }

    if (authMode !== 'reset' && password.length < 8) {
      setErrorMessage('Password must be at least 8 characters.');
      return;
    }

    if (!supabaseReady) {
      setErrorMessage(
        'Live Supabase authentication requires EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_ANON_KEY. Use "Continue setup locally" below.',
      );
      return;
    }

    setIsSubmitting(true);
    try {
      if (authMode === 'register') {
        const res = await api.signUpWithEmail(email, password);
        if (res.requiresEmailConfirmation) {
          setStatusMessage('Account created! Please check your email to confirm, then sign in.');
          setAuthMode('login');
          return;
        }
        await setAuthSession('authenticated', res.userEmail);
        goToStep('welcome-home', { useThemedBlob: true });
      } else if (authMode === 'login') {
        const res = await api.signInWithEmail(email, password);
        await setAuthSession('authenticated', res.userEmail);
        goToStep('welcome-home', { useThemedBlob: true });
      } else {
        await api.sendPasswordReset(email);
        setStatusMessage('Password reset instructions have been sent to your email.');
      }
    } catch (err: any) {
      setErrorMessage(err?.message || 'Authentication failed. Please verify your details and try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleGoogleAuth = () => {
    setErrorMessage(null);
    setStatusMessage(
      'Google OAuth requires an interactive browser redirect flow configured in Supabase Dashboard Auth Providers.',
    );
  };

  const handleDeferredPreview = async () => {
    await setAuthSession('guest_deferred', email.trim() || null);
    goToStep('welcome-home', { useThemedBlob: true });
  };

  return (
    <EditorialOnboardingShell
      stepKey="auth"
      eyebrow="07 · Account"
      heading={
        authMode === 'register'
          ? 'Save your wellness space.'
          : authMode === 'login'
            ? 'Welcome back.'
            : 'Reset your password.'
      }
      supportingText={
        authMode === 'reset'
          ? 'Enter your account email and we will send recovery instructions once connected.'
          : 'Sync your routines, theme, and progress securely across devices.'
      }
      mosiState={errorMessage ? 'confused' : 'idle'}
      mode="editorial"
      onBack={goBack}
      primaryLabel={
        isSubmitting
          ? 'Please wait...'
          : authMode === 'register'
            ? 'Create account'
            : authMode === 'login'
              ? 'Sign in'
              : 'Send reset link'
      }
      primaryDisabled={isSubmitting}
      onPrimaryPress={() => void handleEmailSubmit()}
      secondaryLabel="Continue setup locally"
      onSecondaryPress={() => void handleDeferredPreview()}
    >
      <View style={styles.container}>
        <View style={[styles.modeTabs, { borderColor: editorialTheme.colors.border }]}>
          {(['register', 'login', 'reset'] as AuthMode[]).map((tab) => {
            const active = authMode === tab;
            return (
              <Pressable
                key={tab}
                onPress={() => {
                  setAuthMode(tab);
                  setErrorMessage(null);
                  setStatusMessage(null);
                }}
                style={[
                  styles.modeTab,
                  active && { backgroundColor: editorialTheme.colors.textPrimary },
                ]}
              >
                <AppText
                  variant="caption"
                  mode="editorial"
                  style={{
                    color: active
                      ? editorialTheme.colors.onAccent
                      : editorialTheme.colors.textSecondary,
                    fontWeight: active ? '600' : '400',
                  }}
                >
                  {tab === 'register' ? 'Register' : tab === 'login' ? 'Sign in' : 'Reset'}
                </AppText>
              </Pressable>
            );
          })}
        </View>

        <View style={styles.fields}>
          <TextInput
            value={email}
            onChangeText={setEmail}
            placeholder="Email address"
            placeholderTextColor={editorialTheme.colors.textMuted}
            keyboardType="email-address"
            autoCapitalize="none"
            autoCorrect={false}
            style={[
              styles.input,
              {
                backgroundColor: editorialTheme.colors.surface,
                borderColor: editorialTheme.colors.border,
                color: editorialTheme.colors.textPrimary,
              },
            ]}
          />

          {authMode !== 'reset' ? (
            <TextInput
              value={password}
              onChangeText={setPassword}
              placeholder="Password (8+ characters)"
              placeholderTextColor={editorialTheme.colors.textMuted}
              secureTextEntry
              autoCapitalize="none"
              style={[
                styles.input,
                {
                  backgroundColor: editorialTheme.colors.surface,
                  borderColor: editorialTheme.colors.border,
                  color: editorialTheme.colors.textPrimary,
                },
              ]}
            />
          ) : null}
        </View>

        {authMode !== 'reset' ? (
          <Button
            label="Continue with Google"
            onPress={handleGoogleAuth}
            variant="secondary"
            mode="editorial"
          />
        ) : null}

        {!supabaseReady ? (
          <View
            style={[
              styles.noticeBox,
              {
                backgroundColor: editorialTheme.colors.surfaceMuted,
                borderColor: editorialTheme.colors.border,
              },
            ]}
          >
            <AppText variant="micro" tone="secondary" mode="editorial">
              Integration status: Supabase Auth awaiting Phase 2 credentials. All onboarding choices still persist locally across restarts.
            </AppText>
          </View>
        ) : null}

        {errorMessage ? (
          <AppText
            variant="caption"
            mode="editorial"
            style={{ color: editorialTheme.colors.error }}
          >
            {errorMessage}
          </AppText>
        ) : null}

        {statusMessage ? (
          <AppText variant="caption" tone="primary" mode="editorial">
            {statusMessage}
          </AppText>
        ) : null}
      </View>
    </EditorialOnboardingShell>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: Spacing.md,
  },
  modeTabs: {
    flexDirection: 'row',
    borderWidth: 1,
    borderRadius: Radii.pill,
    padding: 3,
  },
  modeTab: {
    flex: 1,
    paddingVertical: Spacing.xs,
    borderRadius: Radii.pill,
    alignItems: 'center',
  },
  fields: {
    gap: Spacing.sm,
  },
  input: {
    minHeight: 48,
    borderWidth: 1,
    borderRadius: Radii.md,
    paddingHorizontal: Spacing.md,
    fontSize: Typography.sizes.body,
  },
  noticeBox: {
    borderWidth: 1,
    borderRadius: Radii.md,
    padding: Spacing.sm,
  },
});
