import React, { Component, ErrorInfo, ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { Spacing } from '../../theme';
import { Mosi } from '../mosi';
import { AppText } from './AppText';
import { Button } from './Button';

interface ErrorBoundaryProps {
  children: ReactNode;
  onReset?: () => void;
}

interface ErrorBoundaryState {
  hasError: boolean;
}

/**
 * Root React Error Boundary to prevent unhandled UI exceptions from crashing
 * the application without a recovery path. Never exposes raw stack traces in UI.
 */
export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(_: Error): ErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: Error, _info: ErrorInfo): void {
    // Log sanitized error message only in development
    if (__DEV__) {
      console.warn('[ErrorBoundary] Recovered from UI error:', error.message);
    }
  }

  handleRecover = () => {
    this.setState({ hasError: false });
    this.props.onReset?.();
  };

  render() {
    if (this.state.hasError) {
      return (
        <View style={styles.container}>
          <Mosi state="confused" size="lg" variant="editorial" />
          <AppText variant="h2" mode="editorial" style={styles.title}>
            Something unexpected happened
          </AppText>
          <AppText variant="body" mode="editorial" tone="secondary" style={styles.subtitle}>
            Your wellness data is safe. Tap below to reload this view.
          </AppText>
          <Button label="Try Again" variant="primary" onPress={this.handleRecover} />
        </View>
      );
    }

    return this.props.children;
  }
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Spacing.xl,
    backgroundColor: '#F5F0E8',
    gap: Spacing.md,
  },
  title: {
    textAlign: 'center',
  },
  subtitle: {
    textAlign: 'center',
    maxWidth: 300,
  },
});
