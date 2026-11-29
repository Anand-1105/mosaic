import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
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
import { EditorialOnboardingShell } from '../../src/components/onboarding/EditorialOnboardingShell';
import { useOnboardingNavigation } from '../../src/components/onboarding/useOnboardingNavigation';
import { AppText, Button, Card, Chip } from '../../src/components/ui';
import { CHILD_AGE_GROUPS } from '../../src/features/onboarding/constants';
import { useOnboarding } from '../../src/providers/OnboardingProvider';
import { api } from '../../src/services/apiClient';
import { Radii, Spacing, Typography, useTheme } from '../../src/theme';
import type {
  AssessmentQuestion,
  ConversationalAssessmentResult,
  RecommendationsResult,
} from '../../src/types/api';

// Categories according to specification Step A
const WELLNESS_CATEGORIES = [
  { id: 'skin_body', label: 'Skin and bodycare' },
  { id: 'hair_scalp', label: 'Hair and scalp care' },
  { id: 'hair_growth', label: 'Hair growth' },
  { id: 'personal_care', label: 'Personal care' },
  { id: 'kids_nutrition', label: "Children's nutrition" },
  { id: 'general_wellness', label: 'General wellness' },
];

// Contextual concerns based on chosen categories according to Step B
const CONCERNS_BY_CATEGORY: Record<string, string[]> = {
  skin_body: [
    'Acne and breakouts',
    'Excess oil',
    'Dryness',
    'Uneven skin tone',
    'Pigmentation',
    'Skin sensitivity',
    'Body acne',
    'General skin maintenance',
  ],
  hair_scalp: [
    'Dandruff',
    'Oily scalp',
    'Dry scalp',
    'Hair fall',
    'Hair thinning',
    'Hair growth',
    'Scalp irritation',
    'General hair maintenance',
  ],
  personal_care: [
    'Underarm care',
    'Odour concerns',
    'Uneven skin tone',
    'Sensitivity',
    'General hygiene',
  ],
  kids_nutrition: [
    'Picky eating & nutritional gaps',
    'Taste & texture preferences',
    'Immunity & vitality',
    'Consistent routine maintenance',
  ],
  general_wellness: [
    'Daily energy & focus',
    'Sleep rhythm',
    'Gut balance',
    'Stress resilience',
  ],
};

export default function OnboardingPersonalisationScreen() {
  const { goToStep, goBack } = useOnboardingNavigation();
  const { state, setDisplayName, updateGuardianInfo } = useOnboarding();
  const { editorialTheme } = useTheme();

  // Internal adaptive stage: 'categories' -> 'concerns' -> 'characteristics' -> 'preferences' -> 'ready'
  const [stage, setStage] = useState<'categories' | 'concerns' | 'characteristics' | 'preferences'>('categories');

  // Multi-selection state
  const [selectedCats, setSelectedCats] = useState<string[]>(['skin_body']);
  const [selectedConcerns, setSelectedConcerns] = useState<string[]>([]);
  const [skinType, setSkinType] = useState<string>('unsure');
  const [scalpType, setScalpType] = useState<string>('unsure');
  const [routineComplexity, setRoutineComplexity] = useState<string>('moderate');

  // Conversational "I don't know, help me" assessment modal state
  const [assessmentModalVisible, setAssessmentModalVisible] = useState(false);
  const [activeDomain, setActiveDomain] = useState<'skincare' | 'haircare'>('skincare');
  const [currentQuestion, setCurrentQuestion] = useState<AssessmentQuestion | null>(null);
  const [assessmentResult, setAssessmentResult] = useState<ConversationalAssessmentResult | null>(null);
  const [assessmentLoading, setAssessmentLoading] = useState(false);

  // Safeguard check for Little Joys
  const hasLittleJoys = state.selectedBrands.includes('little_joys') || selectedCats.includes('kids_nutrition');
  const needsGuardianConfirmation = hasLittleJoys && !state.guardianInfo.guardianConfirmed;

  const toggleCategory = (id: string) => {
    setSelectedCats((prev) =>
      prev.includes(id) ? (prev.length > 1 ? prev.filter((c) => c !== id) : prev) : [...prev, id]
    );
  };

  const toggleConcern = (concern: string) => {
    setSelectedConcerns((prev) =>
      prev.includes(concern) ? prev.filter((c) => c !== concern) : [...prev, concern]
    );
  };

  // Launch the signature "I don't know, help me" conversational assessment
  const startConversationalAssessment = async (domain: 'skincare' | 'haircare') => {
    setActiveDomain(domain);
    setAssessmentLoading(true);
    setAssessmentResult(null);
    setAssessmentModalVisible(true);
    try {
      const q = await api.getInitialAssessmentQuestion(domain);
      setCurrentQuestion(q);
    } catch {
      // offline fallback handles it
    } finally {
      setAssessmentLoading(false);
    }
  };

  const handleAnswerQuestion = async (optionKey: string) => {
    if (!currentQuestion) return;
    setAssessmentLoading(true);
    try {
      const res = await api.submitAssessmentAnswer({
        question_key: currentQuestion.question_key,
        domain: activeDomain,
        selected_option_keys: [optionKey],
      });
      if (res.is_completed && res.provisional_classification) {
        setAssessmentResult(res);
        setCurrentQuestion(null);
        if (activeDomain === 'skincare') {
          setSkinType(res.provisional_classification.type_key);
        } else {
          setScalpType(res.provisional_classification.type_key);
        }
      } else if (res.next_question) {
        setCurrentQuestion(res.next_question);
      }
    } catch {
      // safe fallback
    } finally {
      setAssessmentLoading(false);
    }
  };

  const handleNextStage = async () => {
    if (stage === 'categories') {
      setStage('concerns');
    } else if (stage === 'concerns') {
      setStage('characteristics');
    } else if (stage === 'characteristics') {
      setStage('preferences');
    } else {
      // Sync structured assessment to remote Supabase backend
      try {
        await api.updateWellnessProfile({
          shopping_for: hasLittleJoys ? 'child' : 'myself',
          selected_categories: selectedCats.map((c) => WELLNESS_CATEGORIES.find((wc) => wc.id === c)?.label || c),
          stated_concerns: selectedConcerns,
          characteristics: { skin_type: skinType, scalp_type: scalpType },
          user_confirmed_classifications: { skin_type: skinType, scalp_type: scalpType },
          is_completed: true,
          completion_step: 'completed',
        });
        await api.updateProductPreferences({
          routine_complexity: routineComplexity,
        });
      } catch {
        // graceful offline fallback
      }
      goToStep('auth');
    }
  };

  const availableConcerns = Array.from(
    new Set(
      selectedCats.flatMap((catId) => CONCERNS_BY_CATEGORY[catId] || [])
    )
  );

  return (
    <EditorialOnboardingShell
      stepKey="personalisation"
      eyebrow={
        stage === 'categories'
          ? '06 · Step A — Interests'
          : stage === 'concerns'
          ? '06 · Step B — Concerns'
          : stage === 'characteristics'
          ? '06 · Step C — Characteristics'
          : '06 · Step D — Preferences'
      }
      heading={
        stage === 'categories'
          ? 'What should we nurture?'
          : stage === 'concerns'
          ? 'Tell Mosi what you notice.'
          : stage === 'characteristics'
          ? 'Understanding your biology.'
          : 'Your routine rhythm.'
      }
      supportingText={
        stage === 'categories'
          ? 'Choose any wellness areas you would like Mosi to help guide.'
          : stage === 'concerns'
          ? 'Select anything you experience. These are personal notes, never medical diagnoses.'
          : stage === 'characteristics'
          ? "Tell us your known type, or let Mosi guide you with 'Help me figure it out'."
          : 'Tailor routine complexity and preferences to your daily pace.'
      }
      mosiState={stage === 'characteristics' ? 'thinking' : 'encouraging'}
      mode="editorial"
      onBack={stage === 'categories' ? goBack : () => setStage(stage === 'preferences' ? 'characteristics' : stage === 'characteristics' ? 'concerns' : 'categories')}
      onSkip={hasLittleJoys ? undefined : () => goToStep('auth')}
      primaryLabel={stage === 'preferences' ? 'Continue' : 'Next Step'}
      onPrimaryPress={handleNextStage}
      primaryDisabled={needsGuardianConfirmation}
    >
      <View style={styles.sections}>
        {/* User Nickname field (shown on categories stage) */}
        {stage === 'categories' && (
          <View style={styles.fieldGroup}>
            <AppText variant="caption" tone="secondary" mode="editorial">
              First name or nickname (optional)
            </AppText>
            <TextInput
              value={state.displayName}
              onChangeText={(text) => void setDisplayName(text)}
              placeholder="How should Mosi greet you?"
              placeholderTextColor={editorialTheme.colors.textMuted}
              autoCapitalize="words"
              style={[
                styles.input,
                {
                  backgroundColor: editorialTheme.colors.surface,
                  borderColor: editorialTheme.colors.border,
                  color: editorialTheme.colors.textPrimary,
                },
              ]}
            />
          </View>
        )}

        {/* STEP A: CATEGORIES */}
        {stage === 'categories' && (
          <View style={styles.fieldGroup}>
            <AppText variant="caption" tone="secondary" mode="editorial">
              Select wellness areas of interest (multiple allowed)
            </AppText>
            <View style={styles.chipWrap}>
              {WELLNESS_CATEGORIES.map((cat) => (
                <Chip
                  key={cat.id}
                  label={cat.label}
                  mode="editorial"
                  selected={selectedCats.includes(cat.id)}
                  onPress={() => toggleCategory(cat.id)}
                />
              ))}
            </View>
          </View>
        )}

        {/* STEP B: CONTEXTUAL CONCERNS */}
        {stage === 'concerns' && (
          <View style={styles.fieldGroup}>
            <AppText variant="caption" tone="secondary" mode="editorial">
              Which concerns apply to you?
            </AppText>
            <View style={styles.chipWrap}>
              {availableConcerns.map((concern) => (
                <Chip
                  key={concern}
                  label={concern}
                  mode="editorial"
                  selected={selectedConcerns.includes(concern)}
                  onPress={() => toggleConcern(concern)}
                />
              ))}
            </View>
          </View>
        )}

        {/* STEP C: CHARACTERISTICS & "I DON'T KNOW, HELP ME" */}
        {stage === 'characteristics' && (
          <View style={styles.fieldGroup}>
            {selectedCats.includes('skin_body') && (
              <View style={styles.subCard}>
                <View style={styles.subCardHeader}>
                  <AppText variant="title" mode="editorial">
                    Skin Type
                  </AppText>
                  <TouchableOpacity
                    style={styles.helpPill}
                    onPress={() => startConversationalAssessment('skincare')}
                  >
                    <Ionicons name="sparkles" size={14} color={editorialTheme.colors.accent} />
                    <AppText variant="caption" tone="accent" mode="editorial" style={{ fontWeight: '700' }}>
                      Not sure? Ask Mosi
                    </AppText>
                  </TouchableOpacity>
                </View>
                <View style={styles.chipWrap}>
                  {['oily', 'dry', 'combination', 'normal', 'sensitive', 'unsure'].map((t) => (
                    <Chip
                      key={t}
                      label={t.charAt(0).toUpperCase() + t.slice(1)}
                      mode="editorial"
                      selected={skinType === t}
                      onPress={() => setSkinType(t)}
                    />
                  ))}
                </View>
              </View>
            )}

            {(selectedCats.includes('hair_scalp') || selectedCats.includes('hair_growth')) && (
              <View style={styles.subCard}>
                <View style={styles.subCardHeader}>
                  <AppText variant="title" mode="editorial">
                    Scalp Type
                  </AppText>
                  <TouchableOpacity
                    style={styles.helpPill}
                    onPress={() => startConversationalAssessment('haircare')}
                  >
                    <Ionicons name="sparkles" size={14} color={editorialTheme.colors.accent} />
                    <AppText variant="caption" tone="accent" mode="editorial" style={{ fontWeight: '700' }}>
                      Not sure? Ask Mosi
                    </AppText>
                  </TouchableOpacity>
                </View>
                <View style={styles.chipWrap}>
                  {['oily', 'dry', 'normal', 'dandruff_prone', 'unsure'].map((t) => (
                    <Chip
                      key={t}
                      label={t.replace('_', ' ').charAt(0).toUpperCase() + t.replace('_', ' ').slice(1)}
                      mode="editorial"
                      selected={scalpType === t}
                      onPress={() => setScalpType(t)}
                    />
                  ))}
                </View>
              </View>
            )}
          </View>
        )}

        {/* STEP D: PREFERENCES & COMPLEXITY */}
        {stage === 'preferences' && (
          <View style={styles.fieldGroup}>
            <AppText variant="caption" tone="secondary" mode="editorial">
              Preferred routine complexity
            </AppText>
            <View style={styles.chipWrap}>
              {[
                { key: 'minimal', label: 'Minimal (1–2 core steps)' },
                { key: 'moderate', label: 'Moderate (Balanced 3 steps)' },
                { key: 'detailed', label: 'Detailed (Multi-step complete)' },
              ].map((rc) => (
                <Chip
                  key={rc.key}
                  label={rc.label}
                  mode="editorial"
                  selected={routineComplexity === rc.key}
                  onPress={() => setRoutineComplexity(rc.key)}
                />
              ))}
            </View>
          </View>
        )}

        {/* Little Joys Guardian Safeguard */}
        {hasLittleJoys && (
          <View style={styles.fieldGroup}>
            <AppText variant="caption" tone="secondary" mode="editorial">
              Little Joys child age group
            </AppText>
            <View style={styles.chipWrap}>
              {CHILD_AGE_GROUPS.map((group) => (
                <Chip
                  key={group.id}
                  label={group.label}
                  mode="editorial"
                  selected={state.guardianInfo.childAgeGroup === group.id}
                  onPress={() =>
                    void updateGuardianInfo({
                      childAgeGroup: group.id,
                      isParentOrGuardian: true,
                    })
                  }
                />
              ))}
            </View>

            <Pressable
              onPress={() =>
                void updateGuardianInfo({
                  guardianConfirmed: !state.guardianInfo.guardianConfirmed,
                  isParentOrGuardian: true,
                })
              }
              style={[
                styles.guardianCheck,
                {
                  backgroundColor: editorialTheme.colors.surface,
                  borderColor: state.guardianInfo.guardianConfirmed
                    ? editorialTheme.colors.accent
                    : editorialTheme.colors.border,
                },
              ]}
            >
              <Ionicons
                name={
                  state.guardianInfo.guardianConfirmed
                    ? 'checkbox'
                    : 'square-outline'
                }
                size={20}
                color={
                  state.guardianInfo.guardianConfirmed
                    ? editorialTheme.colors.accent
                    : editorialTheme.colors.textMuted
                }
              />
              <AppText variant="caption" mode="editorial" style={styles.guardianLabel}>
                I confirm I am the parent or legal guardian answering nutrition questions for this child.
              </AppText>
            </Pressable>
          </View>
        )}
      </View>

      {/* CONVERSATIONAL MOSI ASSESSMENT MODAL ("I DON'T KNOW, HELP ME") */}
      <Modal
        visible={assessmentModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setAssessmentModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <Card style={styles.modalCard} elevated>
            <View style={styles.mosiHeaderRow}>
              <Mosi
                state={currentQuestion?.mosi_state || (assessmentResult ? 'celebrating' : 'thinking')}
                size="md"
                variant="themed"
              />
              <View style={{ flex: 1 }}>
                <AppText variant="caption" tone="accent" style={{ fontWeight: '700' }}>
                  MOSI DIAGNOSTIC COMPANION
                </AppText>
                <AppText variant="title">
                  {activeDomain === 'skincare' ? 'Skin Rhythm Check' : 'Scalp Balance Check'}
                </AppText>
              </View>
              <TouchableOpacity onPress={() => setAssessmentModalVisible(false)}>
                <Ionicons name="close" size={24} color="#FFF" />
              </TouchableOpacity>
            </View>

            {assessmentLoading ? (
              <View style={styles.modalLoading}>
                <ActivityIndicator size="large" />
                <AppText variant="caption" tone="secondary" style={{ marginTop: 8 }}>
                  Mosi is listening & analyzing...
                </AppText>
              </View>
            ) : currentQuestion ? (
              <View style={styles.questionSection}>
                <View style={styles.dialogueBubble}>
                  <AppText variant="body" style={styles.dialogueText}>
                    "{currentQuestion.mosi_dialogue}"
                  </AppText>
                </View>

                <AppText variant="caption" tone="secondary" style={{ marginTop: 8 }}>
                  SELECT YOUR TYPICAL OBSERVATION:
                </AppText>

                <View style={styles.optionsList}>
                  {currentQuestion.options.map((opt) => (
                    <TouchableOpacity
                      key={opt.key}
                      style={styles.optionButton}
                      onPress={() => handleAnswerQuestion(opt.key)}
                      activeOpacity={0.7}
                    >
                      <AppText variant="body" style={{ flex: 1 }}>
                        {opt.label}
                      </AppText>
                      <Ionicons name="arrow-forward" size={16} color={editorialTheme.colors.accent} />
                    </TouchableOpacity>
                  ))}
                </View>
              </View>
            ) : assessmentResult ? (
              <View style={styles.resultSection}>
                <View style={styles.resultBadge}>
                  <Ionicons name="checkmark-circle" size={22} color={editorialTheme.colors.accent} />
                  <AppText variant="title" tone="accent">
                    {assessmentResult.provisional_classification?.display_name || 'Classification Found'}
                  </AppText>
                </View>

                <AppText variant="body" style={styles.resultExplanation}>
                  {assessmentResult.mosi_explanation}
                </AppText>

                <AppText variant="caption" tone="secondary" style={{ fontStyle: 'italic', marginBottom: 16 }}>
                  This provisional classification has been applied to your assessment. You may adjust or confirm it at any time.
                </AppText>

                <Button
                  label="Apply to Profile"
                  variant="primary"
                  onPress={() => setAssessmentModalVisible(false)}
                />
              </View>
            ) : null}
          </Card>
        </View>
      </Modal>
    </EditorialOnboardingShell>
  );
}

const styles = StyleSheet.create({
  sections: {
    gap: Spacing.lg,
  },
  fieldGroup: {
    gap: Spacing.xs,
  },
  input: {
    minHeight: 52,
    borderWidth: 1,
    borderRadius: Radii.md,
    paddingHorizontal: Spacing.md,
    fontSize: Typography.sizes.body,
  },
  chipWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.xs,
  },
  subCard: {
    backgroundColor: 'rgba(128, 128, 128, 0.08)',
    borderRadius: Radii.md,
    padding: Spacing.md,
    gap: Spacing.sm,
    marginBottom: Spacing.xs,
  },
  subCardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  helpPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(239, 161, 110, 0.15)',
    paddingVertical: 4,
    paddingHorizontal: 8,
    borderRadius: Radii.pill,
  },
  guardianCheck: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
    padding: Spacing.sm,
    borderWidth: 1,
    borderRadius: Radii.md,
    marginTop: Spacing.xs,
  },
  guardianLabel: {
    flex: 1,
    lineHeight: 18,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.75)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: Spacing.md,
  },
  modalCard: {
    width: '100%',
    maxWidth: 420,
    backgroundColor: '#1E1E1E',
    borderRadius: 20,
    padding: Spacing.lg,
    gap: Spacing.md,
  },
  mosiHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(128, 128, 128, 0.2)',
    paddingBottom: Spacing.sm,
  },
  modalLoading: {
    padding: Spacing.xl,
    alignItems: 'center',
  },
  questionSection: {
    gap: Spacing.sm,
  },
  dialogueBubble: {
    backgroundColor: 'rgba(239, 161, 110, 0.12)',
    borderRadius: 14,
    padding: Spacing.md,
    borderLeftWidth: 3,
    borderLeftColor: '#EFA16E',
  },
  dialogueText: {
    fontStyle: 'italic',
    lineHeight: 22,
  },
  optionsList: {
    gap: Spacing.xs,
    marginTop: 4,
  },
  optionButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: 'rgba(128, 128, 128, 0.12)',
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 12,
  },
  resultSection: {
    gap: Spacing.sm,
    alignItems: 'center',
    paddingVertical: Spacing.sm,
  },
  resultBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  resultExplanation: {
    textAlign: 'center',
    lineHeight: 22,
    marginVertical: 4,
  },
});
