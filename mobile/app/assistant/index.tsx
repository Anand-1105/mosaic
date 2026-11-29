import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import React, { useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';

import { Mosi } from '../../src/components/mosi';
import { AppText, Card, ScreenContainer } from '../../src/components/ui';
import { useOnboarding } from '../../src/providers/OnboardingProvider';
import { api } from '../../src/services/apiClient';
import { Radii, Shadows, Spacing, Typography, useTheme } from '../../src/theme';
import type { ChatMessage } from '../../src/types/chat';

const SUGGESTED_PROMPTS = [
  'How does Redensyl compare to standard hair serums?',
  'Can I take Biotin gummies with multivitamins?',
  'What are the key benefits of Sprouted Ragi in Nutri-Mix?',
  'How do I layer 10% Niacinamide in my routine?',
];

export default function MosiAssistantModalScreen() {
  const { theme } = useTheme();
  const { state: onboardingState } = useOnboarding();

  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome-1',
      role: 'assistant',
      content: `Hello! I'm Mosi, your Mosaic wellness companion. Ask me anything about your products, verified active ingredients, or routines for Man Matters, Be Bodywise, and Little Joys.`,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    },
  ]);
  const [inputText, setInputText] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [mosiState, setMosiState] = useState<'idle' | 'thinking' | 'responding' | 'listening'>('idle');

  const flatListRef = useRef<FlatList>(null);

  const handleSend = async (textToSend?: string) => {
    const query = (textToSend || inputText).trim();
    if (!query || isSending) return;

    const userMsg: ChatMessage = {
      id: `usr-${Date.now()}`,
      role: 'user',
      content: query,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };

    setMessages((prev) => [...prev, userMsg]);
    setInputText('');
    setIsSending(true);
    setMosiState('thinking');

    try {
      const history = [...messages, userMsg].map((m) => ({
        role: m.role,
        content: m.content,
      }));

      setMosiState('responding');
      const res = await api.sendChatMessage(history, onboardingState.selectedBrands);

      const assistantMsg: ChatMessage = {
        id: `asst-${Date.now()}`,
        role: 'assistant',
        content: res.content,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        referenced_products: res.referenced_products,
      };

      setMessages((prev) => [...prev, assistantMsg]);
      setMosiState('idle');
    } catch (err: any) {
      const errorMsg: ChatMessage = {
        id: `err-${Date.now()}`,
        role: 'assistant',
        content: `I'm having a brief connection pause. Please try asking again in a moment.`,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      };
      setMessages((prev) => [...prev, errorMsg]);
      setMosiState('idle');
    } finally {
      setIsSending(false);
    }
  };

  return (
    <ScreenContainer mode="themed" padded={false}>
      <KeyboardAvoidingView
        style={styles.keyboardRoot}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        {/* Header */}
        <View style={styles.header}>
          <View style={styles.headerTitleRow}>
            <Mosi state={mosiState} size="xs" variant="themed" />
            <View>
              <AppText variant="title">Mosi Assistant</AppText>
              <AppText variant="micro" tone="accent" style={{ fontWeight: '600' }}>
                POWERED BY GROQCLOUD & VERIFIED RAG
              </AppText>
            </View>
          </View>
          <Pressable
            onPress={() => router.back()}
            accessibilityRole="button"
            accessibilityLabel="Close assistant"
            hitSlop={12}
            style={styles.closeBtn}
          >
            <Ionicons name="close" size={24} color={theme.colors.textPrimary} />
          </Pressable>
        </View>

        {/* Message Stream */}
        <FlatList
          ref={flatListRef}
          data={messages}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.messageList}
          onContentSizeChange={() => flatListRef.current?.scrollToEnd({ animated: true })}
          renderItem={({ item }) => {
            const isUser = item.role === 'user';
            return (
              <View
                style={[
                  styles.msgRow,
                  isUser ? styles.msgRowUser : styles.msgRowAssistant,
                ]}
              >
                {!isUser ? (
                  <View style={styles.avatarWrap}>
                    <Mosi state={mosiState} size="xs" variant="themed" />
                  </View>
                ) : null}

                <View
                  style={[
                    styles.bubble,
                    isUser
                      ? [styles.bubbleUser, { backgroundColor: theme.colors.accent }]
                      : [styles.bubbleAssistant, { backgroundColor: theme.colors.surface, borderColor: theme.colors.borderSubtle }],
                    Shadows.subtle,
                  ]}
                >
                  <AppText
                    variant="body"
                    style={{
                      color: isUser ? theme.colors.onAccent : theme.colors.textPrimary,
                      lineHeight: 22,
                    }}
                  >
                    {item.content}
                  </AppText>

                  {item.referenced_products && item.referenced_products.length > 0 ? (
                    <View style={styles.referencedBadgeRow}>
                      {item.referenced_products.map((title: string) => (
                        <View
                          key={title}
                          style={[
                            styles.referencedBadge,
                            { backgroundColor: theme.colors.surfaceMuted },
                          ]}
                        >
                          <Ionicons name="shield-checkmark" size={12} color={theme.colors.accent} />
                          <AppText variant="micro" tone="secondary">
                            {title}
                          </AppText>
                        </View>
                      ))}
                    </View>
                  ) : null}

                  <AppText
                    variant="micro"
                    style={{
                      color: isUser ? theme.colors.onAccent : theme.colors.textMuted,
                      alignSelf: 'flex-end',
                      marginTop: 4,
                      opacity: 0.8,
                    }}
                  >
                    {item.timestamp}
                  </AppText>
                </View>
              </View>
            );
          }}
          ListFooterComponent={
            isSending ? (
              <View style={styles.typingIndicatorRow}>
                <Mosi state="thinking" size="xs" variant="themed" />
                <View style={[styles.typingBubble, { backgroundColor: theme.colors.surface }]}>
                  <ActivityIndicator size="small" color={theme.colors.accent} />
                  <AppText variant="micro" tone="secondary">
                    Mosi is checking verified formulations...
                  </AppText>
                </View>
              </View>
            ) : undefined
          }
        />

        {/* Suggested Prompts Carousel */}
        {messages.length <= 2 ? (
          <View style={styles.promptTray}>
            <FlatList
              horizontal
              data={SUGGESTED_PROMPTS}
              showsHorizontalScrollIndicator={false}
              keyExtractor={(item) => item}
              contentContainerStyle={styles.promptList}
              renderItem={({ item }) => (
                <Pressable
                  onPress={() => void handleSend(item)}
                  style={[
                    styles.promptPill,
                    { backgroundColor: theme.colors.surface, borderColor: theme.colors.border },
                  ]}
                >
                  <AppText variant="caption" tone="secondary">
                    {item}
                  </AppText>
                </Pressable>
              )}
            />
          </View>
        ) : null}

        {/* Chat Input Bar */}
        <View
          style={[
            styles.inputBar,
            { backgroundColor: theme.colors.surface, borderTopColor: theme.colors.borderSubtle },
          ]}
        >
          <TextInput
            value={inputText}
            onChangeText={setInputText}
            placeholder="Ask about ingredients, routines, timing..."
            placeholderTextColor={theme.colors.textMuted}
            style={[styles.inputField, { color: theme.colors.textPrimary }]}
            multiline
            maxLength={500}
          />
          <Pressable
            onPress={() => void handleSend()}
            disabled={!inputText.trim() || isSending}
            style={[
              styles.sendBtn,
              {
                backgroundColor: inputText.trim() && !isSending ? theme.colors.accent : theme.colors.surfaceMuted,
              },
            ]}
          >
            <Ionicons
              name="arrow-up"
              size={20}
              color={inputText.trim() && !isSending ? theme.colors.onAccent : theme.colors.textMuted}
            />
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  keyboardRoot: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.lg,
    paddingTop: Spacing.md,
    paddingBottom: Spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: '#E2D8C8',
  },
  headerTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  closeBtn: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  messageList: {
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md,
    gap: Spacing.md,
  },
  msgRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: Spacing.xs,
    maxWidth: '86%',
  },
  msgRowUser: {
    alignSelf: 'flex-end',
  },
  msgRowAssistant: {
    alignSelf: 'flex-start',
  },
  avatarWrap: {
    marginBottom: 4,
  },
  bubble: {
    borderRadius: Radii.lg,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    maxWidth: '100%',
  },
  bubbleUser: {
    borderBottomRightRadius: 4,
  },
  bubbleAssistant: {
    borderBottomLeftRadius: 4,
    borderWidth: 1,
  },
  referencedBadgeRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 4,
    marginTop: Spacing.xs,
  },
  referencedBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: Spacing.xs,
    paddingVertical: 2,
    borderRadius: Radii.pill,
  },
  typingIndicatorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
    paddingTop: Spacing.xs,
  },
  typingBubble: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.xs,
    borderRadius: Radii.pill,
  },
  promptTray: {
    paddingBottom: Spacing.xs,
  },
  promptList: {
    paddingHorizontal: Spacing.lg,
    gap: Spacing.xs,
  },
  promptPill: {
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.xs,
    borderRadius: Radii.pill,
    borderWidth: 1,
  },
  inputBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.xs,
    borderTopWidth: 1,
    gap: Spacing.xs,
  },
  inputField: {
    flex: 1,
    maxHeight: 90,
    fontSize: Typography.sizes.body,
    paddingVertical: Spacing.xs,
  },
  sendBtn: {
    width: 40,
    height: 40,
    borderRadius: Radii.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
