import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { router } from 'expo-router';
import React, { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  Linking,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';

import { Mosi } from '../../src/components/mosi';
import { ExpandableIngredientCard } from '../../src/components/product/ExpandableIngredientCard';
import { AppText, Button, Card, Chip, ScreenContainer } from '../../src/components/ui';
import { WebCameraModal } from '../../src/components/WebCameraModal';
import {
  addOrReplacePanel,
  canStartExtraction,
  CapturedPanel,
  getCompatibilityBadgeMeta,
  PANEL_OPTIONS,
  removePanel,
  SCANNER_CATEGORIES,
  ScannerFlowStep,
  SUBCATEGORIES_BY_CATEGORY,
} from '../../src/features/scanner/scannerFlow';
import { api } from '../../src/services/apiClient';
import { Radii, Spacing, useTheme } from '../../src/theme';
import type {
  ScanHistoryItem,
  ScannerAnalyseResponse,
  ScannerCategory,
  ScannerExtractResponse,
  ScannerPanelType,
} from '../../src/types/api';

const QUICK_SAMPLES = [
  {
    label: 'Mosaic · Redensyl Hair Tonic',
    text: 'Man Matters Advanced Hair Tonic\nIngredients: Redensyl (3%), Procapil (3%), Saw Palmetto Extract, Purified Water, Propanediol\nDirections: Apply 1 ml once daily to clean dry scalp.\nWarnings: For external scalp use only. Keep out of reach of children.',
  },
  {
    label: 'External · CeraVe Cleanser',
    text: 'CeraVe Foaming Facial Cleanser\nBrand: CeraVe\nIngredients: Aqua, Cocamidopropyl Hydroxysultaine, Niacinamide, Ceramide NP, Ceramide AP, Hyaluronic Acid, Glycerin\nUsage: Massage cleanser onto wet skin. Rinse.',
  },
  {
    label: 'Kids · Little Joys Nutri-Mix',
    text: 'Little Joys Kids Nutri-Mix with Millets & DHA\nIntended for children aged 2-12 years\nIngredients: Sprouted Ragi (Eleusine Coracana), Algal DHA (Omega-3), Almonds & Walnuts, Fructooligosaccharides\nServing Size: 1 scoop (15 g)\nAllergens: Contains tree nuts (almonds, walnuts) and sprouted millets.\nDirections: Stir 15 g daily into warm milk under guardian supervision.',
  },
];

export default function UniversalScannerTabScreen() {
  const { theme } = useTheme();

  // Multi-step flow state
  const [step, setStep] = useState<ScannerFlowStep>('capture');
  const [activePanelType, setActivePanelType] = useState<ScannerPanelType>('front');
  const [panels, setPanels] = useState<CapturedPanel[]>([]);
  const [manualInputText, setManualInputText] = useState('');

  // Extraction & review state (Step 2 & 3)
  const [extractResult, setExtractResult] = useState<ScannerExtractResponse | null>(null);
  const [editedOcrText, setEditedOcrText] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<ScannerCategory>('unknown');
  const [selectedSubcategory, setSelectedSubcategory] = useState<string | undefined>(undefined);
  const [guardianConfirmed, setGuardianConfirmed] = useState(false);

  // Report state (Step 4, 5, 6)
  const [report, setReport] = useState<ScannerAnalyseResponse | null>(null);
  const [isExtracting, setIsExtracting] = useState(false);
  const [isAnalysing, setIsAnalysing] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [savedSuccess, setSavedSuccess] = useState(false);
  const [flowError, setFlowError] = useState<string | null>(null);

  // Scan History Modal
  const [historyVisible, setHistoryVisible] = useState(false);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyItems, setHistoryItems] = useState<ScanHistoryItem[]>([]);

  // Web Webcam Modal
  const [webCameraVisible, setWebCameraVisible] = useState(false);
  const [pendingReplacePanelId, setPendingReplacePanelId] = useState<string | undefined>(undefined);

  const handlePickPanelImage = async (useCamera: boolean, replacePanelId?: string) => {
    // If desktop web user taps "Take Photo", launch browser MediaDevices camera modal
    if (useCamera && Platform.OS === 'web') {
      setPendingReplacePanelId(replacePanelId);
      setWebCameraVisible(true);
      return;
    }

    try {
      setFlowError(null);
      const perm = useCamera
        ? await ImagePicker.requestCameraPermissionsAsync()
        : await ImagePicker.requestMediaLibraryPermissionsAsync();

      if (!perm.granted) {
        Alert.alert(
          'Permission Required',
          `Please allow ${useCamera ? 'camera' : 'photo library'} access to photograph readable product labels.`
        );
        return;
      }

      const pickerRes = useCamera
        ? await ImagePicker.launchCameraAsync({
            mediaTypes: ['images'],
            quality: 0.85,
            base64: true,
          })
        : await ImagePicker.launchImageLibraryAsync({
            mediaTypes: ['images'],
            quality: 0.85,
            base64: true,
          });

      if (!pickerRes.canceled && pickerRes.assets?.[0]) {
        const asset = pickerRes.assets[0];
        const nextPanel: CapturedPanel = {
          id: replacePanelId || `${activePanelType}-${Date.now()}`,
          panel_type: activePanelType,
          uri: asset.uri,
          base64: asset.base64 ?? undefined,
        };
        setPanels((prev) => addOrReplacePanel(prev, nextPanel));
      }
    } catch (err: any) {
      Alert.alert('Image Selection Error', err?.message || 'Unable to load image.');
    }
  };

  const handleWebCameraCapture = (captured: { uri: string; base64: string }) => {
    const nextPanel: CapturedPanel = {
      id: pendingReplacePanelId || `${activePanelType}-${Date.now()}`,
      panel_type: activePanelType,
      uri: captured.uri,
      base64: captured.base64,
    };
    setPanels((prev) => addOrReplacePanel(prev, nextPanel));
    setPendingReplacePanelId(undefined);
  };

  const handleExtractLabels = async () => {
    if (isExtracting || !canStartExtraction(panels, manualInputText)) return;
    setFlowError(null);
    setIsExtracting(true);
    try {
      const res = await api.extractScannerLabels({
        images: panels.map((p) => ({
          panel_type: p.panel_type,
          image_base64: p.base64,
          manual_panel_text: p.manual_panel_text,
        })),
        manual_text: manualInputText.trim() || undefined,
      });

      setExtractResult(res);
      setEditedOcrText(res.merged_ocr_text || manualInputText.trim());
      setSelectedCategory(res.suggested_category);
      setSelectedSubcategory(res.suggested_subcategory || undefined);
      setStep('review');
    } catch (err: any) {
      setFlowError(err?.message || 'OCR extraction failed. Your inputs are preserved; tap Retry.');
    } finally {
      setIsExtracting(false);
    }
  };

  const handleRunAnalysis = async (isReanalyse: boolean = false) => {
    if (isAnalysing || !editedOcrText.trim()) return;
    setFlowError(null);
    setSavedSuccess(false);
    setStep('analysing');
    setIsAnalysing(true);

    try {
      const payload = {
        ocr_text: extractResult?.merged_ocr_text || editedOcrText,
        corrected_text: editedOcrText.trim(),
        selected_category: selectedCategory,
        selected_subcategory: selectedSubcategory,
        image_count: panels.length,
        guardian_confirmed: guardianConfirmed || undefined,
      };
      const res = isReanalyse
        ? await api.reanalyseScannedProduct(payload)
        : await api.analyseScannedProduct(payload);
      setReport(res);
      setStep('report');
    } catch (err: any) {
      setFlowError(err?.message || 'Analysis could not complete. Your edits are preserved below.');
      setStep('category');
    } finally {
      setIsAnalysing(false);
    }
  };

  const handleSaveScan = async () => {
    if (!report || isSaving || savedSuccess) return;
    setIsSaving(true);
    try {
      await api.saveScanReport({
        extracted_ocr_text: extractResult?.merged_ocr_text || editedOcrText,
        corrected_user_text: editedOcrText,
        image_count: panels.length,
        report,
      });
      setSavedSuccess(true);
      Alert.alert('Scan Saved', 'Your personalized Mosi report has been saved privately to Scan History.');
    } catch (err: any) {
      Alert.alert('Save Failed', err?.message || 'Could not save scan right now.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleOpenHistory = async () => {
    setHistoryVisible(true);
    setHistoryLoading(true);
    try {
      const res = await api.getScanHistory();
      setHistoryItems(res.items || []);
    } catch {
      setHistoryItems([]);
    } finally {
      setHistoryLoading(false);
    }
  };

  const handleDeleteHistoryItem = (scanId: string) => {
    Alert.alert('Delete Saved Scan', 'Permanently delete this saved scan report?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          try {
            await api.deleteScanHistoryItem(scanId);
            setHistoryItems((prev) => prev.filter((item) => item.id !== scanId));
          } catch (err: any) {
            Alert.alert('Error', err?.message || 'Could not delete scan item.');
          }
        },
      },
    ]);
  };

  const handleReset = () => {
    setStep('capture');
    setPanels([]);
    setManualInputText('');
    setExtractResult(null);
    setEditedOcrText('');
    setSelectedCategory('unknown');
    setSelectedSubcategory(undefined);
    setGuardianConfirmed(false);
    setReport(null);
    setSavedSuccess(false);
    setFlowError(null);
  };

  const stepIndex =
    step === 'capture' ? 1 : step === 'review' ? 2 : step === 'category' ? 3 : step === 'analysing' ? 4 : 5;

  return (
    <ScreenContainer mode="themed" padded={false}>
      {/* Top Bar */}
      <View style={styles.header}>
        <View style={{ flex: 1 }}>
          <AppText variant="caption" tone="secondary">
            Universal AI Scanner · Step {stepIndex} of 5
          </AppText>
          <AppText variant="h1">Scan & Understand</AppText>
        </View>
        <View style={styles.headerActions}>
          <Pressable
            onPress={() => void handleOpenHistory()}
            accessibilityRole="button"
            accessibilityLabel="View scan history"
            style={[
              styles.historyBtn,
              { backgroundColor: theme.colors.surfaceMuted, borderColor: theme.colors.border },
            ]}
          >
            <Ionicons name="time-outline" size={18} color={theme.colors.textPrimary} />
            <AppText variant="micro" style={{ fontWeight: '600' }}>
              History
            </AppText>
          </Pressable>
          <Mosi
            state={
              isExtracting || isAnalysing
                ? 'scanning'
                : step === 'report'
                  ? 'celebrating'
                  : 'idle'
            }
            size="sm"
            variant="themed"
          />
        </View>
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        {flowError ? (
          <Card elevated style={styles.errorBanner}>
            <Ionicons name="alert-circle" size={18} color="#C53030" />
            <AppText variant="caption" style={{ color: '#C53030', flex: 1 }}>
              {flowError}
            </AppText>
          </Card>
        ) : null}

        {/* STEP 1: MULTI-IMAGE CAPTURE & UPLOAD */}
        {step === 'capture' ? (
          <View style={styles.stepWrap}>
            <Card elevated style={styles.guidanceCard}>
              <View style={styles.guidanceRow}>
                <Ionicons name="scan-outline" size={24} color={theme.colors.accent} />
                <View style={{ flex: 1, gap: 2 }}>
                  <AppText variant="title">Any Skincare, Haircare or Nutrition Product</AppText>
                  <AppText variant="caption" tone="secondary">
                    Works with Man Matters, Be Bodywise, Little Joys, or any external brand. Keep ingredient lists and nutrition panels flat, sharp, and well-lit.
                  </AppText>
                </View>
              </View>
            </Card>

            <Card elevated style={styles.card}>
              <AppText variant="title">1. Select Label Panel & Add Photos</AppText>
              <View style={styles.pillRow}>
                {PANEL_OPTIONS.map((opt) => (
                  <Chip
                    key={opt.id}
                    label={opt.label}
                    selected={activePanelType === opt.id}
                    onPress={() => setActivePanelType(opt.id)}
                  />
                ))}
              </View>

              <View style={styles.btnRow}>
                <Button
                  label="Take Photo"
                  onPress={() => void handlePickPanelImage(true)}
                  style={{ flex: 1 }}
                />
                <Button
                  label="From Gallery"
                  variant="secondary"
                  onPress={() => void handlePickPanelImage(false)}
                  style={{ flex: 1 }}
                />
              </View>

              {panels.length > 0 ? (
                <View style={styles.panelList}>
                  <AppText variant="caption" tone="secondary" style={{ fontWeight: '600' }}>
                    Added Photos ({panels.length})
                  </AppText>
                  {panels.map((p) => (
                    <View
                      key={p.id}
                      style={[
                        styles.panelThumbRow,
                        { backgroundColor: theme.colors.surfaceMuted, borderColor: theme.colors.borderSubtle },
                      ]}
                    >
                      {p.uri ? (
                        <Image source={{ uri: p.uri }} style={styles.thumbImg} />
                      ) : (
                        <View style={[styles.thumbImg, styles.thumbPlaceholder]}>
                          <Ionicons name="document-text-outline" size={20} color={theme.colors.textMuted} />
                        </View>
                      )}
                      <View style={{ flex: 1 }}>
                        <AppText variant="body" style={{ fontWeight: '600' }}>
                          {PANEL_OPTIONS.find((o) => o.id === p.panel_type)?.label || p.panel_type}
                        </AppText>
                        <AppText variant="micro" tone="secondary">
                          Ready for OCR extraction
                        </AppText>
                      </View>
                      <Pressable
                        onPress={() => void handlePickPanelImage(false, p.id)}
                        style={styles.smallActionBtn}
                      >
                        <AppText variant="micro" tone="accent" style={{ fontWeight: '600' }}>
                          Replace
                        </AppText>
                      </Pressable>
                      <Pressable
                        onPress={() => setPanels((prev) => removePanel(prev, p.id))}
                        style={styles.smallActionBtn}
                      >
                        <Ionicons name="trash-outline" size={16} color="#C53030" />
                      </Pressable>
                    </View>
                  ))}
                </View>
              ) : null}
            </Card>

            <Card elevated style={styles.card}>
              <AppText variant="title">Or Paste Label Text / Try Examples</AppText>
              <TextInput
                value={manualInputText}
                onChangeText={setManualInputText}
                multiline
                placeholder="Paste ingredients list, nutrition panel, or front label text..."
                placeholderTextColor={theme.colors.textMuted}
                style={[
                  styles.textEditor,
                  {
                    backgroundColor: theme.colors.surface,
                    borderColor: theme.colors.border,
                    color: theme.colors.textPrimary,
                  },
                ]}
              />

              <View style={styles.sampleWrap}>
                {QUICK_SAMPLES.map((s) => (
                  <Pressable
                    key={s.label}
                    onPress={() => setManualInputText(s.text)}
                    style={[styles.samplePill, { borderColor: theme.colors.border }]}
                  >
                    <AppText variant="micro" tone="secondary">
                      {s.label}
                    </AppText>
                  </Pressable>
                ))}
              </View>
            </Card>

            <Button
              label={isExtracting ? 'Extracting OCR Text...' : 'Extract & Review Text'}
              disabled={!canStartExtraction(panels, manualInputText) || isExtracting}
              onPress={() => void handleExtractLabels()}
            />
          </View>
        ) : null}

        {/* STEP 2: REVIEW & CORRECT EXTRACTED TEXT */}
        {step === 'review' && extractResult ? (
          <View style={styles.stepWrap}>
            {extractResult.multi_product_mismatch_detected ? (
              <Card elevated style={styles.mismatchBanner}>
                <Ionicons name="warning" size={20} color="#C53030" />
                <View style={{ flex: 1, gap: 2 }}>
                  <AppText variant="caption" style={{ color: '#C53030', fontWeight: '700' }}>
                    Multiple Products Detected Across Photos
                  </AppText>
                  <AppText variant="micro" style={{ color: '#C53030' }}>
                    {extractResult.mismatch_reason}
                  </AppText>
                </View>
              </Card>
            ) : null}

            <Card elevated style={styles.card}>
              <View style={styles.rowBetween}>
                <AppText variant="title">Extracted Label Facts</AppText>
                <AppText variant="micro" tone="accent" style={{ fontWeight: '700' }}>
                  OCR Confidence: {Math.round(extractResult.extraction_confidence)}%
                </AppText>
              </View>

              <View style={[styles.factsBox, { backgroundColor: theme.colors.surfaceMuted }]}>
                <AppText variant="caption">
                  Product: {extractResult.extracted_fields.product_name || 'Not detected'}
                </AppText>
                <AppText variant="caption">
                  Brand: {extractResult.extracted_fields.brand || 'Not detected'}
                </AppText>
                <AppText variant="caption">
                  Ingredients Found: {extractResult.extracted_fields.ingredient_list.length}
                </AppText>
                {Object.keys(extractResult.extracted_fields.declared_concentrations).length > 0 ? (
                  <AppText variant="caption">
                    Declared Quantities:{' '}
                    {Object.entries(extractResult.extracted_fields.declared_concentrations)
                      .map(([k, v]) => `${k}: ${v}`)
                      .join(', ')}
                  </AppText>
                ) : null}
                {extractResult.extracted_fields.missing_fields.length > 0 ? (
                  <AppText variant="micro" tone="muted" style={{ marginTop: 4 }}>
                    Missing on label: {extractResult.extracted_fields.missing_fields.join(', ')}
                  </AppText>
                ) : null}
              </View>
            </Card>

            <Card elevated style={styles.card}>
              <AppText variant="title">Review & Correct OCR Text</AppText>
              <AppText variant="caption" tone="secondary">
                Fix any spelling mistakes or add missing ingredients before Mosi analyses this product.
              </AppText>
              <TextInput
                value={editedOcrText}
                onChangeText={setEditedOcrText}
                multiline
                style={[
                  styles.textEditor,
                  {
                    minHeight: 160,
                    backgroundColor: theme.colors.surface,
                    borderColor: theme.colors.border,
                    color: theme.colors.textPrimary,
                  },
                ]}
              />
            </Card>

            <View style={styles.btnRow}>
              <Button label="Back" variant="secondary" onPress={() => setStep('capture')} style={{ flex: 1 }} />
              <Button
                label="Next: Confirm Category"
                disabled={!editedOcrText.trim()}
                onPress={() => setStep('category')}
                style={{ flex: 1 }}
              />
            </View>
          </View>
        ) : null}

        {/* STEP 3: PRODUCT CATEGORY CONFIRMATION */}
        {step === 'category' ? (
          <View style={styles.stepWrap}>
            <Card elevated style={styles.card}>
              <AppText variant="title">Confirm Product Category</AppText>
              {extractResult?.needs_category_confirmation ? (
                <AppText variant="caption" style={{ color: theme.colors.warning, fontWeight: '600' }}>
                  Category confidence was low. Please select the correct category below so Mosi applies the right safety rules.
                </AppText>
              ) : (
                <AppText variant="caption" tone="secondary">
                  Mosi suggested {selectedCategory.toUpperCase()}. Confirm or adjust before analysis.
                </AppText>
              )}

              <View style={styles.pillRow}>
                {SCANNER_CATEGORIES.map((c) => (
                  <Chip
                    key={c.id}
                    label={c.label}
                    selected={selectedCategory === c.id}
                    onPress={() => {
                      setSelectedCategory(c.id);
                      setSelectedSubcategory(undefined);
                    }}
                  />
                ))}
              </View>

              <AppText variant="caption" tone="secondary" style={{ marginTop: Spacing.xs }}>
                Subcategory
              </AppText>
              <View style={styles.pillRow}>
                {SUBCATEGORIES_BY_CATEGORY[selectedCategory].map((sub) => (
                  <Chip
                    key={sub}
                    label={sub}
                    selected={selectedSubcategory === sub}
                    onPress={() => setSelectedSubcategory(sub)}
                  />
                ))}
              </View>
            </Card>

            {selectedCategory === 'nutrition' || selectedSubcategory === "Children's nutrition" ? (
              <Card elevated style={styles.card}>
                <Pressable
                  onPress={() => setGuardianConfirmed((prev) => !prev)}
                  style={styles.guardianToggle}
                >
                  <Ionicons
                    name={guardianConfirmed ? 'checkbox' : 'square-outline'}
                    size={22}
                    color={theme.colors.accent}
                  />
                  <AppText variant="caption" style={{ flex: 1 }}>
                    If assessing this nutrition product for a child, confirm parent/guardian authorization.
                  </AppText>
                </Pressable>
              </Card>
            ) : null}

            <View style={styles.btnRow}>
              <Button label="Back" variant="secondary" onPress={() => setStep('review')} style={{ flex: 1 }} />
              <Button
                label="Analyse with Mosi"
                disabled={isAnalysing}
                onPress={() => void handleRunAnalysis(false)}
                style={{ flex: 1 }}
              />
            </View>
          </View>
        ) : null}

        {/* STEP 4: ANALYSING LOADING STATE */}
        {step === 'analysing' ? (
          <Card elevated style={styles.loadingCard}>
            <Mosi state="thinking" size="lg" variant="themed" />
            <ActivityIndicator size="large" color={theme.colors.accent} />
            <AppText variant="title">Mosi is reviewing ingredients & your profile...</AppText>
            <AppText variant="caption" tone="secondary" style={{ textAlign: 'center' }}>
              Checking verified evidence references, user avoidances, and age/nutrition safeguards.
            </AppText>
          </Card>
        ) : null}

        {/* STEP 5 & 6: PERSONALIZED MOSI REPORT */}
        {step === 'report' && report ? (
          <View style={styles.stepWrap}>
            {/* A. Product Identification */}
            <Card elevated style={styles.card}>
              <View style={styles.rowBetween}>
                <View style={[styles.badge, { backgroundColor: theme.colors.accentSoft }]}>
                  <AppText variant="micro" tone="primary" style={{ fontWeight: '700' }}>
                    {report.identification.is_mosaic_catalogue ? 'MOSAIC CATALOGUE' : 'EXTERNAL PRODUCT'} ·{' '}
                    {report.identification.category.toUpperCase()}
                  </AppText>
                </View>
                <AppText variant="micro" tone="muted">
                  ID Conf: {Math.round(report.identification.identification_confidence * 100)}%
                </AppText>
              </View>
              <AppText variant="h2">{report.identification.product_name}</AppText>
              <AppText variant="caption" tone="secondary">
                {report.identification.brand}
                {report.identification.subcategory ? ` · ${report.identification.subcategory}` : ''}
              </AppText>
            </Card>

            {/* B. Compatibility Summary */}
            {(() => {
              const badge = getCompatibilityBadgeMeta(report.compatibility.status);
              const bg =
                badge.tone === 'danger'
                  ? '#FFF5F5'
                  : badge.tone === 'caution'
                    ? '#FFFBEB'
                    : badge.tone === 'positive'
                      ? theme.colors.accentSoft
                      : theme.colors.surfaceMuted;
              const fg =
                badge.tone === 'danger'
                  ? '#C53030'
                  : badge.tone === 'caution'
                    ? '#B7791F'
                    : theme.colors.textPrimary;

              return (
                <Card elevated style={[styles.card, { borderLeftWidth: 4, borderLeftColor: fg }]}>
                  <View style={styles.rowBetween}>
                    <View style={[styles.badge, { backgroundColor: bg }]}>
                      <AppText variant="micro" style={{ color: fg, fontWeight: '700' }}>
                        {badge.label.toUpperCase()}
                      </AppText>
                    </View>
                    {report.compatibility.compatibility_score !== null &&
                    report.compatibility.compatibility_score !== undefined ? (
                      <AppText variant="title" style={{ color: theme.colors.accent, fontWeight: '700' }}>
                        {report.compatibility.compatibility_score}% Match
                      </AppText>
                    ) : null}
                  </View>

                  <AppText variant="body">{report.compatibility.explanation}</AppText>

                  {/assessment/i.test(report.compatibility.explanation || '') ? (
                    <Button
                      label="Start Mosi's Assessment"
                      variant="secondary"
                      onPress={() => router.push('/(onboarding)/personalisation' as never)}
                    />
                  ) : null}

                  {report.compatibility.match_reasons.map((r, i) => (
                    <AppText key={i} variant="caption" tone="secondary">
                      • {r}
                    </AppText>
                  ))}

                  {report.compatibility.requires_professional_guidance ? (
                    <View style={styles.profGuidanceBox}>
                      <Ionicons name="medkit-outline" size={16} color="#C53030" />
                      <AppText variant="micro" style={{ color: '#C53030', flex: 1, fontWeight: '600' }}>
                        Professional consultation recommended before use for pediatric or high-risk situations.
                      </AppText>
                    </View>
                  ) : null}
                </Card>
              );
            })()}

            {/* C. Ingredient Breakdown */}
            <Card elevated style={styles.card}>
              <View style={styles.rowBetween}>
                <AppText variant="title">
                  Ingredient Breakdown ({report.ingredient_breakdown.length})
                </AppText>
                <View style={[styles.badge, { backgroundColor: '#FFFBEB', borderColor: '#D97706', borderWidth: 1 }]}>
                  <AppText variant="micro" style={{ color: '#92400E', fontWeight: '700' }}>
                    EXTRACTED CLAIMS
                  </AppText>
                </View>
              </View>
              {report.ingredient_breakdown.length === 0 ? (
                <AppText variant="caption" tone="secondary">
                  No readable ingredients were extracted. Edit the OCR text to add ingredients and re-analyse.
                </AppText>
              ) : (
                <View style={{ gap: Spacing.xs, marginTop: Spacing.xxs }}>
                  {report.ingredient_breakdown.map((ing, idx) => (
                    <ExpandableIngredientCard
                      key={`${ing.name}-${idx}`}
                      name={ing.name}
                      declared_concentration={ing.declared_concentration}
                      is_key_active={Boolean(ing.declared_concentration)}
                      is_verified_fact={report.identification.is_mosaic_catalogue}
                      what_is_it={ing.what_is_it}
                      what_does_it_do={ing.what_does_it_do}
                      why_it_matters_to_user={ing.why_it_matters_to_user}
                      precautions={ing.precautions}
                      evidence_level={ing.evidence_level}
                      evidence_provenance={ing.evidence_provenance}
                      evidence_url={ing.evidence_url}
                    />
                  ))}
                </View>
              )}
            </Card>

            {/* D. Intended Suitability */}
            <Card elevated style={styles.card}>
              <AppText variant="title">Intended Suitability & Claims</AppText>
              <AppText variant="caption" tone="secondary">
                Target suitability: {report.intended_suitability.target_audience_or_type}
              </AppText>
              {report.intended_suitability.declared_age_suitability ? (
                <AppText variant="caption" tone="secondary">
                  Declared age: {report.intended_suitability.declared_age_suitability}
                </AppText>
              ) : null}
              {report.intended_suitability.manufacturer_claims.length > 0 ? (
                <View style={[styles.factsBox, { backgroundColor: theme.colors.surfaceMuted }]}>
                  <AppText variant="micro" tone="muted" style={{ fontWeight: '700' }}>
                    MANUFACTURER LABEL CLAIMS (UNVERIFIED)
                  </AppText>
                  {report.intended_suitability.manufacturer_claims.map((c, i) => (
                    <AppText key={i} variant="micro" tone="secondary">
                      • {c}
                    </AppText>
                  ))}
                </View>
              ) : null}
            </Card>

            {/* E. Potential Concerns */}
            {(report.potential_concerns.ingredient_avoidances.length > 0 ||
              report.potential_concerns.allergens.length > 0 ||
              report.potential_concerns.precautions.length > 0 ||
              report.potential_concerns.missing_information.length > 0) ? (
              <Card elevated style={styles.card}>
                <AppText variant="title">Potential Concerns & Missing Info</AppText>
                {[
                  ...report.potential_concerns.ingredient_avoidances,
                  ...report.potential_concerns.allergens,
                  ...report.potential_concerns.precautions,
                  ...report.potential_concerns.missing_information,
                ].map((c, i) => (
                  <AppText key={i} variant="caption" tone="secondary">
                    • {c}
                  </AppText>
                ))}
              </Card>
            ) : null}

            {/* F. Mosi's Final Explanation */}
            <Card elevated style={[styles.card, { backgroundColor: theme.colors.surfaceElevated }]}>
              <View style={styles.guidanceRow}>
                <Mosi state="responding" size="sm" variant="themed" />
                <View style={{ flex: 1, gap: 4 }}>
                  <AppText variant="title">Mosi’s Final Note</AppText>
                  <AppText variant="body" tone="secondary">
                    {report.mosi_final_explanation}
                  </AppText>
                </View>
              </View>
              <AppText variant="micro" tone="muted">
                Analysis engine: {report.ai_model} (not a medical diagnosis)
              </AppText>
            </Card>

            {/* Step 6: Save or Discard */}
            <View style={styles.btnRow}>
              <Button
                label={savedSuccess ? 'Saved to History' : isSaving ? 'Saving...' : 'Save Scan Report'}
                disabled={isSaving || savedSuccess}
                onPress={() => void handleSaveScan()}
                style={{ flex: 1 }}
              />
              <Button
                label="Edit Text"
                variant="secondary"
                onPress={() => setStep('review')}
                style={{ flex: 1 }}
              />
            </View>
            <Button label="Discard & Start New Scan" variant="secondary" onPress={handleReset} />
          </View>
        ) : null}
      </ScrollView>

      {/* Scan History Modal */}
      <Modal visible={historyVisible} animationType="slide" onRequestClose={() => setHistoryVisible(false)}>
        <ScreenContainer mode="themed" padded={false}>
          <View style={styles.header}>
            <AppText variant="h2">Saved Scan History</AppText>
            <Pressable onPress={() => setHistoryVisible(false)} hitSlop={10}>
              <Ionicons name="close" size={24} color={theme.colors.textPrimary} />
            </Pressable>
          </View>
          {historyLoading ? (
            <View style={styles.loadingCard}>
              <ActivityIndicator color={theme.colors.accent} size="large" />
            </View>
          ) : historyItems.length === 0 ? (
            <View style={styles.loadingCard}>
              <Mosi state="idle" size="md" variant="themed" />
              <AppText variant="title">No saved scans yet</AppText>
              <AppText variant="caption" tone="secondary">
                Save an analysed product report to revisit ingredients and compatibility later.
              </AppText>
            </View>
          ) : (
            <ScrollView contentContainerStyle={styles.scrollContent}>
              {historyItems.map((item) => (
                <Card key={item.id} elevated style={styles.card}>
                  <View style={styles.rowBetween}>
                    <AppText variant="micro" tone="accent" style={{ fontWeight: '700' }}>
                      {item.category.toUpperCase()}
                    </AppText>
                    <Pressable onPress={() => handleDeleteHistoryItem(item.id)} hitSlop={8}>
                      <Ionicons name="trash-outline" size={18} color="#C53030" />
                    </Pressable>
                  </View>
                  <Pressable
                    onPress={() => {
                      setReport(item.analysis_result);
                      setEditedOcrText(item.corrected_user_text || item.extracted_ocr_text);
                      setSavedSuccess(true);
                      setStep('report');
                      setHistoryVisible(false);
                    }}
                  >
                    <AppText variant="title">{item.product_name || 'Scanned Product'}</AppText>
                    <AppText variant="caption" tone="secondary">
                      {item.brand_name || 'Unspecified Brand'} · {new Date(item.scan_timestamp).toLocaleDateString()}
                    </AppText>
                  </Pressable>
                </Card>
              ))}
            </ScrollView>
          )}
        </ScreenContainer>
      </Modal>

      {/* Web Camera Modal (Desktop Web Only) */}
      <WebCameraModal
        visible={webCameraVisible}
        onClose={() => {
          setWebCameraVisible(false);
          setPendingReplacePanelId(undefined);
        }}
        onCapture={handleWebCameraCapture}
        panelLabel={PANEL_OPTIONS.find((o) => o.id === activePanelType)?.label}
      />
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.lg,
    paddingTop: Spacing.md,
    paddingBottom: Spacing.sm,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
  },
  historyBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: Spacing.sm,
    paddingVertical: 6,
    borderRadius: Radii.pill,
    borderWidth: 1,
  },
  scrollContent: {
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.sm,
    gap: Spacing.md,
    paddingBottom: 120,
  },
  stepWrap: {
    gap: Spacing.md,
  },
  card: {
    gap: Spacing.sm,
  },
  guidanceCard: {
    padding: Spacing.md,
  },
  guidanceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  pillRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.xs,
  },
  btnRow: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  panelList: {
    gap: Spacing.xs,
    marginTop: Spacing.xs,
  },
  panelThumbRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    padding: Spacing.xs,
    borderRadius: Radii.md,
    borderWidth: 1,
  },
  thumbImg: {
    width: 48,
    height: 48,
    borderRadius: Radii.sm,
  },
  thumbPlaceholder: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#EFE8DC',
  },
  smallActionBtn: {
    padding: 6,
  },
  textEditor: {
    minHeight: 110,
    borderWidth: 1,
    borderRadius: Radii.md,
    padding: Spacing.md,
    textAlignVertical: 'top',
    fontSize: 14,
  },
  sampleWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.xs,
  },
  samplePill: {
    paddingHorizontal: Spacing.sm,
    paddingVertical: 6,
    borderRadius: Radii.pill,
    borderWidth: 1,
  },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
    backgroundColor: '#FFF5F5',
  },
  mismatchBanner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing.sm,
    backgroundColor: '#FFF5F5',
    borderColor: '#FEB2B2',
    borderWidth: 1,
  },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.xs,
  },
  factsBox: {
    padding: Spacing.sm,
    borderRadius: Radii.md,
    gap: 2,
  },
  guardianToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  loadingCard: {
    padding: Spacing.xl,
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.md,
  },
  badge: {
    paddingHorizontal: Spacing.sm,
    paddingVertical: 3,
    borderRadius: Radii.pill,
    alignSelf: 'flex-start',
  },
  profGuidanceBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
    backgroundColor: '#FFF5F5',
    padding: Spacing.sm,
    borderRadius: Radii.sm,
  },
  ingItem: {
    paddingBottom: Spacing.sm,
    borderBottomWidth: 1,
    gap: 3,
  },
});
