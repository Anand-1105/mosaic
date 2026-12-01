import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';

import { Mosi } from '../../src/components/mosi';
import { AppText, Button, Card, ScreenContainer } from '../../src/components/ui';
import { useOnboarding } from '../../src/providers/OnboardingProvider';
import { api } from '../../src/services/apiClient';
import {
  clearStoredChatHistory,
  getStoredChatHistory,
  INITIAL_WELCOME_MESSAGE,
  saveStoredChatHistory,
} from '../../src/services/chatStorage';
import { Radii, Shadows, Spacing, Typography, useTheme } from '../../src/theme';
import type {
  BuiltRoutinePlan,
  CompatibilityCheckResult,
  ProductDiscoveryResult,
} from '../../src/types/api';
import type { ChatMessage } from '../../src/types/chat';

const SMART_ACTIONS = [
  { id: 'build_routine', label: 'Build my routine', icon: 'calendar-outline' },
  { id: 'check_compat', label: 'Check compatibility', icon: 'flask-outline' },
  { id: 'find_product', label: 'Find a product', icon: 'search-outline' },
];

const SUGGESTED_PROMPTS = [
  'Build me a simple morning routine for oily skin',
  'Can I use Niacinamide and Vitamin C together?',
  'Find me something for hair fall with Redensyl',
  'What should I use for kids daily nutrition?',
];

export default function MosiAssistantModalScreen() {
  const { theme } = useTheme();
  const { state: onboardingState } = useOnboarding();

  const [messages, setMessages] = useState<ChatMessage[]>([INITIAL_WELCOME_MESSAGE]);
  const [inputText, setInputText] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [mosiState, setMosiState] = useState<'idle' | 'thinking' | 'responding' | 'listening'>('idle');

  // Routine Builder Modal State
  const [routineModalVisible, setRoutineModalVisible] = useState(false);
  const [routineCategory, setRoutineCategory] = useState<'morning' | 'evening' | 'custom'>('morning');
  const [routineComplexity, setRoutineComplexity] = useState<string>('moderate');
  const [generatedPlan, setGeneratedPlan] = useState<BuiltRoutinePlan | null>(null);
  const [isBuildingRoutine, setIsBuildingRoutine] = useState(false);
  const [isSavingRoutine, setIsSavingRoutine] = useState(false);

  // Compatibility Checker Modal State
  const [compatModalVisible, setCompatModalVisible] = useState(false);
  const [availableProducts, setAvailableProducts] = useState<any[]>([]);
  const [selectedProductIds, setSelectedProductIds] = useState<string[]>([]);
  const [compatResult, setCompatResult] = useState<CompatibilityCheckResult | null>(null);
  const [isCheckingCompat, setIsCheckingCompat] = useState(false);

  // Conversational Discovery Modal State
  const [discoveryModalVisible, setDiscoveryModalVisible] = useState(false);
  const [discoveryQuery, setDiscoveryQuery] = useState('');
  const [discoveryResult, setDiscoveryResult] = useState<ProductDiscoveryResult | null>(null);
  const [isSearchingProducts, setIsSearchingProducts] = useState(false);

  const flatListRef = useRef<FlatList>(null);

  useEffect(() => {
    // Load stored chat history from session storage
    void getStoredChatHistory().then((stored) => {
      if (stored && stored.length > 0) {
        setMessages(stored);
      }
    });

    // Load products list for compatibility picker
    void api.getProducts().then((res) => {
      setAvailableProducts(Array.isArray(res) ? res : []);
    });
  }, []);

  const handleSend = async (textToSend?: string) => {
    const query = (textToSend || inputText).trim();
    if (!query || isSending) return;

    const userMsg: ChatMessage = {
      id: `usr-${Date.now()}`,
      role: 'user',
      content: query,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };

    setMessages((prev) => {
      const next = [...prev, userMsg];
      void saveStoredChatHistory(next);
      return next;
    });
    setInputText('');
    setIsSending(true);
    setMosiState('thinking');

    try {
      const history = [...messages, userMsg].map((m) => ({
        role: m.role,
        content: m.content,
      }));

      setMosiState('responding');
      // Call Phase 6 Context-Aware Assistant
      const res = await api.sendContextualChat(history, onboardingState.selectedBrands);

      const assistantMsg: ChatMessage = {
        id: `asst-${Date.now()}`,
        role: 'assistant',
        content: res.content,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        referenced_products: res.referenced_products,
        suggested_followups: res.suggested_followups,
      };

      setMessages((prev) => {
        const next = [...prev, assistantMsg];
        void saveStoredChatHistory(next);
        return next;
      });
      setMosiState('idle');
    } catch {
      // Fallback
      setMessages((prev) => {
        const next: ChatMessage[] = [
          ...prev,
          {
            id: `asst-err-${Date.now()}`,
            role: 'assistant',
            content: "I'm temporarily unable to reach our clinical knowledge base. Here is a verified principle: be consistent with your routine and patch test new actives.",
            timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          },
        ];
        void saveStoredChatHistory(next);
        return next;
      });
      setMosiState('idle');
    } finally {
      setIsSending(false);
    }
  };

  const handleActionPress = (actionId: string) => {
    if (actionId === 'build_routine') {
      setRoutineModalVisible(true);
    } else if (actionId === 'check_compat') {
      setCompatModalVisible(true);
    } else if (actionId === 'find_product') {
      setDiscoveryModalVisible(true);
    }
  };

  const handleBuildRoutine = async () => {
    setIsBuildingRoutine(true);
    try {
      const plan = await api.buildRoutinePlan({
        goal: `Personalised ${routineCategory} routine`,
        category: routineCategory,
        complexity: routineComplexity,
      });
      setGeneratedPlan(plan);
    } catch (err: any) {
      Alert.alert('Error', err?.message || 'Could not build routine plan');
    } finally {
      setIsBuildingRoutine(false);
    }
  };

  const handleSaveRoutine = async () => {
    if (!generatedPlan) return;
    setIsSavingRoutine(true);
    try {
      await api.saveBuiltRoutine(generatedPlan);
      Alert.alert('Routine Saved', `"${generatedPlan.title}" is now active in your daily routines!`);
      setRoutineModalVisible(false);
      setGeneratedPlan(null);
    } catch (err: any) {
      Alert.alert('Save Failed', err?.message || 'Could not save routine');
    } finally {
      setIsSavingRoutine(false);
    }
  };

  const toggleProductSelection = (id: string) => {
    setSelectedProductIds((prev) =>
      prev.includes(id) ? prev.filter((p) => p !== id) : [...prev, id]
    );
  };

  const handleRunCompatibility = async () => {
    if (selectedProductIds.length < 2) {
      Alert.alert('Select Products', 'Please choose at least 2 products to evaluate formulation compatibility.');
      return;
    }
    setIsCheckingCompat(true);
    try {
      const result = await api.checkProductCompatibility(selectedProductIds);
      setCompatResult(result);
    } catch (err: any) {
      Alert.alert('Analysis Error', err?.message || 'Could not check compatibility');
    } finally {
      setIsCheckingCompat(false);
    }
  };

  const handleRunDiscovery = async () => {
    if (!discoveryQuery.trim()) return;
    setIsSearchingProducts(true);
    try {
      const result = await api.discoverProductsConversational(discoveryQuery.trim());
      setDiscoveryResult(result);
    } catch (err: any) {
      Alert.alert('Search Error', err?.message || 'Could not search products');
    } finally {
      setIsSearchingProducts(false);
    }
  };

  return (
    <ScreenContainer mode="themed" padded={false}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.keyboardContainer}
      >
        {/* Header */}
        <View style={[styles.header, { borderBottomColor: theme.colors.borderSubtle }]}>
          <View style={styles.headerTitleGroup}>
            <Mosi state={mosiState} size="sm" variant="themed" />
            <View>
              <AppText variant="title">Mosi Assistant</AppText>
              <AppText variant="micro" tone="secondary">
                Context-Aware · Powered by Verified Catalogue RAG
              </AppText>
            </View>
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <TouchableOpacity
              onPress={() => {
                const refreshed: ChatMessage[] = [
                  {
                    id: `welcome-${Date.now()}`,
                    role: 'assistant',
                    content: `Hello! I'm Mosi, your persistent Mosaic wellness companion. Conversation refreshed. How can I guide your wellness rhythm today?`,
                    timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
                  },
                ];
                setMessages(refreshed);
                void clearStoredChatHistory();
              }}
              accessibilityLabel="Reset conversation"
              style={[styles.closeBtn, { backgroundColor: theme.colors.surfaceMuted }]}
            >
              <Ionicons name="refresh-outline" size={18} color={theme.colors.textPrimary} />
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => router.back()}
              accessibilityLabel="Close assistant"
              style={[styles.closeBtn, { backgroundColor: theme.colors.surfaceMuted }]}
            >
              <Ionicons name="close" size={20} color={theme.colors.textPrimary} />
            </TouchableOpacity>
          </View>
        </View>

        {/* Action Pills Bar */}
        <View style={[styles.actionBar, { backgroundColor: theme.colors.surface }]}>
          {SMART_ACTIONS.map((action) => (
            <TouchableOpacity
              key={action.id}
              style={[styles.actionPill, { borderColor: theme.colors.border }]}
              onPress={() => handleActionPress(action.id)}
            >
              <Ionicons name={action.icon as any} size={14} color={theme.colors.accent} />
              <AppText variant="caption" tone="secondary" style={{ fontWeight: '600' }}>
                {action.label}
              </AppText>
            </TouchableOpacity>
          ))}
        </View>

        {/* Message Stream */}
        <FlatList
          ref={flatListRef}
          data={messages}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.messageList}
          onLayout={() => flatListRef.current?.scrollToEnd({ animated: false })}
          onContentSizeChange={() => flatListRef.current?.scrollToEnd({ animated: true })}
          renderItem={({ item }) => {
            const isUser = item.role === 'user';
            return (
              <View
                style={[
                  styles.messageRow,
                  isUser ? styles.messageRowUser : styles.messageRowAssistant,
                ]}
              >
                {!isUser ? (
                  <View style={styles.assistantAvatar}>
                    <Mosi state="idle" size="xs" variant="themed" />
                  </View>
                ) : null}

                <View
                  style={[
                    styles.messageBubble,
                    isUser
                      ? [styles.userBubble, { backgroundColor: theme.colors.accent }]
                      : [styles.assistantBubble, { backgroundColor: theme.colors.surface }],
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

                  {/* Referenced Products Badges */}
                  {item.referenced_products?.length ? (
                    <View style={styles.referencedContainer}>
                      {item.referenced_products.map((title: string) => (
                        <TouchableOpacity
                          key={title}
                          onPress={() => router.push('/(tabs)/discover' as never)}
                          style={[
                            styles.referencedBadge,
                            { backgroundColor: theme.colors.surfaceMuted },
                          ]}
                        >
                          <Ionicons name="shield-checkmark" size={12} color={theme.colors.accent} />
                          <AppText variant="micro" tone="secondary">
                            {title}
                          </AppText>
                        </TouchableOpacity>
                      ))}
                    </View>
                  ) : null}

                  {/* Contextual Suggested Follow-ups */}
                  {item.suggested_followups?.length ? (
                    <View style={styles.followupsContainer}>
                      {item.suggested_followups.map((followup: string) => (
                        <TouchableOpacity
                          key={followup}
                          onPress={() => void handleSend(followup)}
                          style={[
                            styles.followupChip,
                            { backgroundColor: theme.colors.surfaceElevated, borderColor: theme.colors.border },
                          ]}
                        >
                          <Ionicons name="chatbubble-ellipses-outline" size={11} color={theme.colors.accent} />
                          <AppText variant="micro" tone="secondary" style={{ flexShrink: 1 }}>
                            {followup}
                          </AppText>
                        </TouchableOpacity>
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
                    Mosi is checking your wellness profile & verified catalogue...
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
            placeholder="Ask Mosi about routines, compatibility, ingredients..."
            placeholderTextColor={theme.colors.textMuted}
            style={[styles.textInput, { color: theme.colors.textPrimary }]}
            onSubmitEditing={() => void handleSend()}
            returnKeyType="send"
          />
          <Pressable
            onPress={() => void handleSend()}
            disabled={!inputText.trim() || isSending}
            style={[
              styles.sendButton,
              {
                backgroundColor:
                  inputText.trim() && !isSending ? theme.colors.accent : theme.colors.surfaceMuted,
              },
            ]}
          >
            <Ionicons
              name="arrow-up"
              size={18}
              color={inputText.trim() && !isSending ? theme.colors.onAccent : theme.colors.textMuted}
            />
          </Pressable>
        </View>
      </KeyboardAvoidingView>

      {/* MODAL 1: INTELLIGENT ROUTINE BUILDER */}
      <Modal visible={routineModalVisible} transparent animationType="slide">
        <View style={styles.modalOverlay}>
          <Card style={styles.modalCard} elevated>
            <View style={styles.modalHeader}>
              <View>
                <AppText variant="title">Intelligent Routine Builder</AppText>
                <AppText variant="caption" tone="secondary">
                  Construct a balanced plan from verified catalogue items
                </AppText>
              </View>
              <TouchableOpacity onPress={() => setRoutineModalVisible(false)}>
                <Ionicons name="close" size={24} color="#FFF" />
              </TouchableOpacity>
            </View>

            <ScrollView contentContainerStyle={{ gap: Spacing.sm }}>
              <AppText variant="caption" tone="secondary">
                ROUTINE TIMING
              </AppText>
              <View style={styles.pillRow}>
                {(['morning', 'evening', 'custom'] as const).map((cat) => (
                  <TouchableOpacity
                    key={cat}
                    style={[
                      styles.choicePill,
                      routineCategory === cat && { backgroundColor: theme.colors.accent },
                    ]}
                    onPress={() => setRoutineCategory(cat)}
                  >
                    <AppText
                      variant="caption"
                      style={{ color: routineCategory === cat ? theme.colors.onAccent : '#FFF' }}
                    >
                      {cat.toUpperCase()}
                    </AppText>
                  </TouchableOpacity>
                ))}
              </View>

              <AppText variant="caption" tone="secondary" style={{ marginTop: 6 }}>
                COMPLEXITY LEVEL
              </AppText>
              <View style={styles.pillRow}>
                {[
                  { id: 'minimal', label: 'Minimal (1-2 Steps)' },
                  { id: 'moderate', label: 'Moderate (3 Steps)' },
                  { id: 'detailed', label: 'Detailed (Multi-Step)' },
                ].map((comp) => (
                  <TouchableOpacity
                    key={comp.id}
                    style={[
                      styles.choicePill,
                      routineComplexity === comp.id && { backgroundColor: theme.colors.accent },
                    ]}
                    onPress={() => setRoutineComplexity(comp.id)}
                  >
                    <AppText
                      variant="caption"
                      style={{ color: routineComplexity === comp.id ? theme.colors.onAccent : '#FFF' }}
                    >
                      {comp.label}
                    </AppText>
                  </TouchableOpacity>
                ))}
              </View>

              {!generatedPlan ? (
                <Button
                  label={isBuildingRoutine ? 'Assembling Steps...' : 'Generate Routine Plan'}
                  variant="primary"
                  onPress={handleBuildRoutine}
                  disabled={isBuildingRoutine}
                  style={{ marginTop: Spacing.sm }}
                />
              ) : (
                <View style={styles.planContainer}>
                  <View style={styles.planHeader}>
                    <AppText variant="title" tone="accent">
                      {generatedPlan.title}
                    </AppText>
                    <AppText variant="caption" tone="secondary">
                      {generatedPlan.rationale}
                    </AppText>
                  </View>

                  {generatedPlan.steps.map((st) => (
                    <View key={st.order_index} style={styles.stepCard}>
                      <View style={styles.stepNumPill}>
                        <AppText variant="caption" style={{ fontWeight: '700', color: '#FFF' }}>
                          #{st.order_index}
                        </AppText>
                      </View>
                      <View style={{ flex: 1 }}>
                        <AppText variant="title">{st.title}</AppText>
                        <AppText variant="caption" tone="secondary">
                          {st.why_included}
                        </AppText>
                        <AppText variant="micro" tone="accent" style={{ marginTop: 2 }}>
                          Dosage: {st.dosage}
                        </AppText>
                      </View>
                    </View>
                  ))}

                  <View style={styles.modalActions}>
                    <Button
                      label="Regenerate"
                      variant="secondary"
                      onPress={handleBuildRoutine}
                      disabled={isSavingRoutine}
                    />
                    <Button
                      label={isSavingRoutine ? 'Saving...' : 'Add to My Routines'}
                      variant="primary"
                      onPress={handleSaveRoutine}
                      disabled={isSavingRoutine}
                    />
                  </View>
                </View>
              )}
            </ScrollView>
          </Card>
        </View>
      </Modal>

      {/* MODAL 2: PRODUCT COMPATIBILITY CHECKER */}
      <Modal visible={compatModalVisible} transparent animationType="slide">
        <View style={styles.modalOverlay}>
          <Card style={styles.modalCard} elevated>
            <View style={styles.modalHeader}>
              <View>
                <AppText variant="title">Product Compatibility</AppText>
                <AppText variant="caption" tone="secondary">
                  Check active ingredient interactions before layering
                </AppText>
              </View>
              <TouchableOpacity onPress={() => setCompatModalVisible(false)}>
                <Ionicons name="close" size={24} color="#FFF" />
              </TouchableOpacity>
            </View>

            <ScrollView contentContainerStyle={{ gap: Spacing.sm }}>
              <AppText variant="caption" tone="secondary">
                SELECT PRODUCTS TO EVALUATE:
              </AppText>
              <View style={{ gap: 6 }}>
                {availableProducts.slice(0, 5).map((p) => {
                  const isSel = selectedProductIds.includes(p.id);
                  return (
                    <TouchableOpacity
                      key={p.id}
                      style={[styles.prodSelectRow, isSel && styles.prodSelectRowActive]}
                      onPress={() => toggleProductSelection(p.id)}
                    >
                      <Ionicons
                        name={isSel ? 'checkbox' : 'square-outline'}
                        size={18}
                        color={isSel ? theme.colors.accent : theme.colors.textMuted}
                      />
                      <View style={{ flex: 1 }}>
                        <AppText variant="caption" style={{ fontWeight: '600' }}>
                          {p.title}
                        </AppText>
                        <AppText variant="micro" tone="secondary">
                          {p.brand_name} · {p.category}
                        </AppText>
                      </View>
                    </TouchableOpacity>
                  );
                })}
              </View>

              <Button
                label={isCheckingCompat ? 'Analyzing Formulation...' : 'Check Compatibility'}
                variant="primary"
                onPress={handleRunCompatibility}
                disabled={isCheckingCompat}
                style={{ marginTop: 6 }}
              />

              {compatResult && (
                <View style={styles.compatResultBox}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <Ionicons
                      name={compatResult.is_compatible ? 'checkmark-circle' : 'warning'}
                      size={20}
                      color={compatResult.is_compatible ? '#06D6A0' : '#FFD166'}
                    />
                    <AppText variant="title">{compatResult.summary}</AppText>
                  </View>
                  <AppText variant="caption" style={{ lineHeight: 18 }}>
                    {compatResult.usage_guidance}
                  </AppText>

                  {compatResult.conflicts.map((c, idx) => (
                    <View key={idx} style={styles.conflictItem}>
                      <AppText variant="caption" tone="accent" style={{ fontWeight: '700' }}>
                        {c.severity.toUpperCase()}: {c.ingredient_1} & {c.ingredient_2}
                      </AppText>
                      <AppText variant="caption" tone="secondary">
                        {c.reason}
                      </AppText>
                      <AppText variant="micro" style={{ fontStyle: 'italic', marginTop: 2 }}>
                        Mosi's advice: {c.recommendation}
                      </AppText>
                    </View>
                  ))}
                </View>
              )}
            </ScrollView>
          </Card>
        </View>
      </Modal>

      {/* MODAL 3: CONVERSATIONAL PRODUCT DISCOVERY */}
      <Modal visible={discoveryModalVisible} transparent animationType="slide">
        <View style={styles.modalOverlay}>
          <Card style={styles.modalCard} elevated>
            <View style={styles.modalHeader}>
              <View>
                <AppText variant="title">Conversational Discovery</AppText>
                <AppText variant="caption" tone="secondary">
                  Natural language search across verified catalogue
                </AppText>
              </View>
              <TouchableOpacity onPress={() => setDiscoveryModalVisible(false)}>
                <Ionicons name="close" size={24} color="#FFF" />
              </TouchableOpacity>
            </View>

            <View style={styles.searchRow}>
              <TextInput
                style={styles.searchInput}
                placeholder="e.g. Products for oily skin with Niacinamide"
                placeholderTextColor={theme.colors.textMuted}
                value={discoveryQuery}
                onChangeText={setDiscoveryQuery}
                onSubmitEditing={handleRunDiscovery}
              />
              <Button
                label={isSearchingProducts ? '...' : 'Find'}
                variant="primary"
                onPress={handleRunDiscovery}
                disabled={isSearchingProducts}
              />
            </View>

            <ScrollView contentContainerStyle={{ gap: Spacing.sm, marginTop: 8 }}>
              {discoveryResult && (
                <>
                  <AppText variant="caption" tone="secondary">
                    {discoveryResult.mosi_explanation}
                  </AppText>
                  {discoveryResult.items.map((prod) => (
                    <View key={prod.product_id} style={styles.discoveredItemCard}>
                      <AppText variant="caption" tone="accent" style={{ fontWeight: '700', textTransform: 'uppercase' }}>
                        {prod.brand_name} · {prod.category}
                      </AppText>
                      <AppText variant="title">{prod.title}</AppText>
                      <AppText variant="caption" tone="secondary" style={{ fontStyle: 'italic' }}>
                        {prod.match_rationale}
                      </AppText>
                      {prod.key_actives.length > 0 && (
                        <AppText variant="micro">
                          Key Actives: {prod.key_actives.join(', ')}
                        </AppText>
                      )}
                    </View>
                  ))}
                </>
              )}
            </ScrollView>
          </Card>
        </View>
      </Modal>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  keyboardContainer: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: Spacing.lg,
    paddingTop: Spacing.md,
    paddingBottom: Spacing.sm,
    borderBottomWidth: 1,
  },
  headerTitleGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: Radii.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionBar: {
    flexDirection: 'row',
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.xs,
    gap: Spacing.xs,
  },
  actionPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingVertical: 5,
    paddingHorizontal: 10,
    borderRadius: Radii.pill,
    borderWidth: 1,
  },
  messageList: {
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.md,
    gap: Spacing.md,
  },
  messageRow: {
    flexDirection: 'row',
    gap: Spacing.xs,
    maxWidth: '85%',
  },
  messageRowUser: {
    alignSelf: 'flex-end',
  },
  messageRowAssistant: {
    alignSelf: 'flex-start',
  },
  assistantAvatar: {
    marginTop: 4,
  },
  messageBubble: {
    padding: Spacing.md,
    borderRadius: Radii.lg,
    gap: 4,
  },
  userBubble: {
    borderBottomRightRadius: 4,
  },
  assistantBubble: {
    borderBottomLeftRadius: 4,
    ...Shadows.subtle,
  },
  referencedContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 4,
    marginTop: 6,
  },
  referencedBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: Radii.pill,
  },
  followupsContainer: {
    marginTop: 8,
    gap: 4,
  },
  followupChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: Radii.pill,
    borderWidth: 1,
  },
  typingIndicatorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
    marginTop: 4,
  },
  typingBubble: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.xs,
    borderRadius: Radii.pill,
    ...Shadows.subtle,
  },
  promptTray: {
    paddingVertical: Spacing.xs,
  },
  promptList: {
    paddingHorizontal: Spacing.md,
    gap: Spacing.xs,
  },
  promptPill: {
    paddingHorizontal: Spacing.md,
    paddingVertical: 8,
    borderRadius: Radii.pill,
    borderWidth: 1,
  },
  inputBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    gap: Spacing.sm,
    borderTopWidth: 1,
  },
  textInput: {
    flex: 1,
    minHeight: 40,
    fontSize: Typography.sizes.body,
  },
  sendButton: {
    width: 36,
    height: 36,
    borderRadius: Radii.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.8)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: Spacing.md,
  },
  modalCard: {
    width: '100%',
    maxWidth: 440,
    maxHeight: '85%',
    backgroundColor: '#1E1E1E',
    borderRadius: 20,
    padding: Spacing.lg,
    gap: Spacing.sm,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(128, 128, 128, 0.2)',
    paddingBottom: Spacing.sm,
  },
  pillRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  choicePill: {
    backgroundColor: 'rgba(128, 128, 128, 0.15)',
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: Radii.pill,
  },
  planContainer: {
    gap: Spacing.sm,
    marginTop: Spacing.xs,
  },
  planHeader: {
    backgroundColor: 'rgba(239, 161, 110, 0.1)',
    borderRadius: 12,
    padding: Spacing.sm,
  },
  stepCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing.sm,
    backgroundColor: 'rgba(128, 128, 128, 0.1)',
    borderRadius: 12,
    padding: Spacing.sm,
  },
  stepNumPill: {
    backgroundColor: '#EFA16E',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 8,
  },
  modalActions: {
    flexDirection: 'row',
    gap: Spacing.sm,
    marginTop: Spacing.xs,
  },
  prodSelectRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    padding: 8,
    borderRadius: 10,
    backgroundColor: 'rgba(128, 128, 128, 0.08)',
  },
  prodSelectRowActive: {
    backgroundColor: 'rgba(239, 161, 110, 0.15)',
    borderWidth: 1,
    borderColor: '#EFA16E',
  },
  compatResultBox: {
    backgroundColor: 'rgba(128, 128, 128, 0.1)',
    borderRadius: 14,
    padding: Spacing.md,
    gap: Spacing.xs,
    marginTop: Spacing.xs,
  },
  conflictItem: {
    backgroundColor: 'rgba(255, 209, 102, 0.1)',
    borderRadius: 10,
    padding: 8,
    marginTop: 4,
  },
  searchRow: {
    flexDirection: 'row',
    gap: Spacing.xs,
    alignItems: 'center',
    marginTop: 4,
  },
  searchInput: {
    flex: 1,
    backgroundColor: 'rgba(128, 128, 128, 0.12)',
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 10,
    color: '#FFF',
  },
  discoveredItemCard: {
    backgroundColor: 'rgba(128, 128, 128, 0.1)',
    borderRadius: 12,
    padding: Spacing.md,
    gap: 4,
  },
});
