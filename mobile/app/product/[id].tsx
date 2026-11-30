import { Ionicons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  View,
} from 'react-native';

import { Mosi } from '../../src/components/mosi';
import { AppText, Button, Card, ScreenContainer } from '../../src/components/ui';
import { api } from '../../src/services/apiClient';
import { Radii, Spacing, useTheme } from '../../src/theme';
import type {
  IngredientIntelligenceItem,
  ProductCompatibilityMatch,
  ProductDetail,
  ProductDetailPersonalizedResponse,
} from '../../src/types/api';

export default function ProductDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { theme } = useTheme();

  const [product, setProduct] = useState<ProductDetail | null>(null);
  const [matchData, setMatchData] = useState<ProductCompatibilityMatch | null>(null);
  const [intelligenceItems, setIntelligenceItems] = useState<IngredientIntelligenceItem[]>([]);
  const [isWhyMosiExpanded, setIsWhyMosiExpanded] = useState(true);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const fetchDetails = async () => {
      if (!id) return;
      try {
        setLoading(true);
        const [prodData, matchRes] = await Promise.all([
          api.getProductDetails(id),
          api.getProductPersonalizedMatch(id).catch(() => null),
        ]);
        if (active) {
          setProduct(prodData);
          if (matchRes) {
            setMatchData(matchRes.compatibility);
            setIntelligenceItems(matchRes.ingredient_intelligence);
          }
        }
      } catch (err: any) {
        if (active) setError(err.message || 'Product could not be loaded.');
      } finally {
        if (active) setLoading(false);
      }
    };
    void fetchDetails();
    return () => {
      active = false;
    };
  }, [id]);

  const handleToggleSave = async () => {
    if (!product) return;
    try {
      setSaving(true);
      const res = await api.toggleSaveProduct(product.id);
      setProduct({ ...product, is_saved: res.is_saved });
    } finally {
      setSaving(false);
    }
  };

  const handleAddToRoutine = () => {
    if (!product) return;
    router.push({
      pathname: '/routine/new',
      params: {
        prefillProductId: product.id,
        prefillTitle: product.title,
        prefillBrand: product.brand_id,
        prefillDosage: product.dosage_guide || '1 dose',
      },
    });
  };

  if (loading) {
    return (
      <ScreenContainer mode="themed">
        <View style={styles.centerState}>
          <ActivityIndicator size="large" color={theme.colors.accent} />
          <AppText variant="caption" tone="secondary">
            Loading verified formulation & ingredient intelligence...
          </AppText>
        </View>
      </ScreenContainer>
    );
  }

  if (error || !product) {
    return (
      <ScreenContainer mode="themed">
        <View style={styles.centerState}>
          <Mosi state="confused" size="md" variant="themed" />
          <AppText variant="h3">Product Not Found</AppText>
          <AppText variant="caption" tone="secondary">
            {error || 'This product does not exist in the verified catalogue.'}
          </AppText>
          <Button label="Back to Discover" variant="secondary" onPress={() => router.back()} />
        </View>
      </ScreenContainer>
    );
  }

  return (
    <ScreenContainer mode="themed" padded={false}>
      {/* Header Bar */}
      <View style={styles.navBar}>
        <Pressable
          onPress={() => router.back()}
          accessibilityRole="button"
          accessibilityLabel="Back"
          hitSlop={12}
          style={styles.navBtn}
        >
          <Ionicons name="arrow-back" size={22} color={theme.colors.textPrimary} />
        </Pressable>
        <AppText variant="title" numberOfLines={1} style={styles.navTitle}>
          {product.brand_name}
        </AppText>
        <Pressable
          onPress={() => void handleToggleSave()}
          disabled={saving}
          accessibilityRole="button"
          accessibilityLabel={product.is_saved ? 'Remove bookmark' : 'Bookmark product'}
          hitSlop={12}
          style={styles.navBtn}
        >
          <Ionicons
            name={product.is_saved ? 'bookmark' : 'bookmark-outline'}
            size={22}
            color={product.is_saved ? theme.colors.accent : theme.colors.textPrimary}
          />
        </Pressable>
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        {/* Brand & Category Badge */}
        <View style={styles.badgeRow}>
          <View style={[styles.badge, { backgroundColor: theme.colors.accentSoft }]}>
            <AppText variant="micro" tone="primary" style={{ fontWeight: '600' }}>
              {product.brand_name.toUpperCase()} · {product.category.toUpperCase()}
            </AppText>
          </View>
          <View style={[styles.badge, { backgroundColor: theme.colors.surfaceMuted }]}>
            <AppText variant="micro" tone="secondary">
              VERIFIED FORMULATION
            </AppText>
          </View>
        </View>

        {/* Title & Subtitle */}
        <AppText variant="h1">{product.title}</AppText>
        {product.subtitle ? (
          <AppText variant="body" tone="secondary">
            {product.subtitle}
          </AppText>
        ) : null}

        {/* Action Row */}
        <View style={styles.primaryActionRow}>
          <Button
            label="Add to Routine"
            onPress={handleAddToRoutine}
            style={{ flex: 1 }}
          />
          {product.reorder_url ? (
            <Pressable
              onPress={() => void Linking.openURL(product.reorder_url!)}
              accessibilityRole="link"
              accessibilityLabel="Order verified product online"
              style={[
                styles.orderBtn,
                { backgroundColor: theme.colors.surface, borderColor: theme.colors.border },
              ]}
            >
              <Ionicons name="cart-outline" size={20} color={theme.colors.textPrimary} />
            </Pressable>
          ) : null}
        </View>

        {/* SECTION 1: WHY MOSI PICKED THIS FOR YOU (Collapsible) */}
        {matchData ? (
          <Card elevated style={[styles.card, styles.whyMosiCard]}>
            <Pressable
              onPress={() => setIsWhyMosiExpanded((prev) => !prev)}
              style={styles.collapsibleHeader}
            >
              <View style={styles.cardHeaderRow}>
                <Mosi state="greeting" size="sm" variant="themed" />
                <View style={{ flex: 1 }}>
                  <AppText variant="title" style={{ fontWeight: '700' }}>
                    Why Mosi picked this for you
                  </AppText>
                  <AppText variant="micro" tone="secondary">
                    {matchData.compatibility_score}% Match · {matchData.match_label}
                  </AppText>
                </View>
              </View>
              <Ionicons
                name={isWhyMosiExpanded ? 'chevron-up' : 'chevron-down'}
                size={20}
                color={theme.colors.textMuted}
              />
            </Pressable>

            {isWhyMosiExpanded ? (
              <View style={styles.whyMosiBody}>
                {/* Short personal reason */}
                <View style={[styles.highlightBox, { backgroundColor: theme.colors.accentSoft }]}>
                  <AppText variant="body" style={{ fontWeight: '600', color: theme.colors.textPrimary }}>
                    {matchData.short_personalized_reason}
                  </AppText>
                </View>

                {/* Stated concerns addressed */}
                {matchData.addressed_concerns.length > 0 ? (
                  <View style={styles.infoRow}>
                    <Ionicons name="checkmark-circle" size={16} color={theme.colors.accent} />
                    <View style={{ flex: 1 }}>
                      <AppText variant="caption" style={{ fontWeight: '600' }}>
                        Addresses your stated concern:
                      </AppText>
                      <AppText variant="caption" tone="secondary">
                        {matchData.addressed_concerns.join(', ')}
                      </AppText>
                    </View>
                  </View>
                ) : null}

                {/* Verified supporting ingredients */}
                {matchData.verified_supporting_ingredients.length > 0 ? (
                  <View style={styles.infoRow}>
                    <Ionicons name="flask" size={16} color={theme.colors.info} />
                    <View style={{ flex: 1 }}>
                      <AppText variant="caption" style={{ fontWeight: '600' }}>
                        Verified ingredients supporting relevance:
                      </AppText>
                      <AppText variant="caption" tone="secondary">
                        {matchData.verified_supporting_ingredients.join(', ')}
                      </AppText>
                    </View>
                  </View>
                ) : null}

                {/* Detailed match reasons */}
                {matchData.detailed_match_reasons.map((reason, idx) => (
                  <View key={`reason-${idx}`} style={styles.bulletRow}>
                    <View style={[styles.bulletDot, { backgroundColor: theme.colors.accent }]} />
                    <AppText variant="caption" tone="secondary" style={{ flex: 1 }}>
                      {reason}
                    </AppText>
                  </View>
                ))}

                {/* Missing information limitations */}
                {matchData.missing_information.length > 0 ? (
                  <View style={styles.limitationBox}>
                    <Ionicons name="information-circle-outline" size={16} color={theme.colors.textMuted} />
                    <View style={{ flex: 1 }}>
                      <AppText variant="micro" tone="secondary" style={{ fontWeight: '600' }}>
                        Missing Profile Information:
                      </AppText>
                      {matchData.missing_information.map((item, i) => (
                        <AppText key={i} variant="micro" tone="muted">
                          · {item}
                        </AppText>
                      ))}
                    </View>
                  </View>
                ) : null}

                {/* User preference warnings */}
                {matchData.preference_warnings.map((warn, i) => (
                  <View key={`pref-${i}`} style={styles.warningAlertBox}>
                    <Ionicons name="alert-circle" size={16} color="#C53030" />
                    <View style={{ flex: 1 }}>
                      <AppText variant="caption" style={{ color: '#C53030', fontWeight: '700' }}>
                        User Preference Conflict
                      </AppText>
                      <AppText variant="micro" style={{ color: '#C53030' }}>
                        {warn}
                      </AppText>
                    </View>
                  </View>
                ))}

                {/* Safety exclusions */}
                {matchData.safety_exclusions.map((exclusion, i) => (
                  <View key={`excl-${i}`} style={[styles.warningAlertBox, { backgroundColor: '#FFF5F5', borderColor: '#E53E3E' }]}>
                    <Ionicons name="hand-left" size={16} color="#E53E3E" />
                    <View style={{ flex: 1 }}>
                      <AppText variant="caption" style={{ color: '#E53E3E', fontWeight: '700' }}>
                        Safety Exclusion Notice
                      </AppText>
                      <AppText variant="micro" style={{ color: '#E53E3E' }}>
                        {exclusion}
                      </AppText>
                    </View>
                  </View>
                ))}
              </View>
            ) : null}
          </Card>
        ) : null}

        {/* Section: Overview */}
        <Card elevated style={styles.card}>
          <AppText variant="title">Product Overview</AppText>
          <AppText variant="body" tone="secondary">
            {product.description}
          </AppText>
        </Card>

        {/* Section: How to Use & Frequency */}
        <Card elevated style={styles.card}>
          <View style={styles.cardHeaderRow}>
            <Ionicons name="time-outline" size={20} color={theme.colors.accent} />
            <AppText variant="title">Usage & Dosage Guidance</AppText>
          </View>
          <AppText variant="body" tone="secondary">
            {product.usage_instructions}
          </AppText>
          {product.dosage_guide ? (
            <View style={[styles.dosageCallout, { backgroundColor: theme.colors.surfaceMuted }]}>
              <AppText variant="caption" style={{ fontWeight: '600' }}>
                Standard Dosage: {product.dosage_guide}
              </AppText>
            </View>
          ) : null}
        </Card>

        {/* Section: Precautions & Safety */}
        <Card elevated style={styles.card}>
          <View style={styles.cardHeaderRow}>
            <Ionicons name="shield-checkmark-outline" size={20} color={theme.colors.warning} />
            <AppText variant="title">Precautions</AppText>
          </View>
          <AppText variant="body" tone="secondary">
            {product.precautions}
          </AppText>
        </Card>

        {/* SECTION 4: INGREDIENT INTELLIGENCE */}
        <Card elevated style={styles.card}>
          <View style={styles.cardHeaderRow}>
            <Ionicons name="flask-outline" size={20} color={theme.colors.accent} />
            <View style={{ flex: 1 }}>
              <AppText variant="title">Ingredient Intelligence ({product.ingredients.length})</AppText>
              <AppText variant="caption" tone="secondary">
                Verified formulations with clear explanations and clinical evidence.
              </AppText>
            </View>
          </View>

          <View style={styles.ingredientList}>
            {intelligenceItems.length === 0 && product.ingredients.length === 0 ? (
              <AppText variant="caption" tone="secondary">
                Detailed active ingredient records are not yet indexed for this item. Refer to package labeling and precautions above.
              </AppText>
            ) : intelligenceItems.length > 0
              ? intelligenceItems.map((ing) => (
                  <View
                    key={ing.id}
                    style={[
                      styles.enhancedIngredientItem,
                      { borderBottomColor: theme.colors.borderSubtle },
                    ]}
                  >
                    <View style={styles.ingHeader}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                        <AppText variant="body" style={{ fontWeight: '700' }}>
                          {ing.name}
                        </AppText>
                        {ing.verified_concentration ? (
                          <View style={[styles.concentrationBadge, { backgroundColor: theme.colors.accentSoft }]}>
                            <AppText variant="micro" tone="primary" style={{ fontWeight: '700' }}>
                              {ing.verified_concentration}
                            </AppText>
                          </View>
                        ) : null}
                      </View>
                      {ing.is_key_active ? (
                        <View style={[styles.activePill, { backgroundColor: theme.colors.accentSoft }]}>
                          <AppText variant="micro" tone="primary" style={{ fontWeight: '600' }}>
                            ACTIVE
                          </AppText>
                        </View>
                      ) : null}
                    </View>

                    {/* What is it? */}
                    <View style={styles.qaBlock}>
                      <AppText variant="micro" tone="muted" style={{ fontWeight: '700' }}>
                        WHAT IS IT?
                      </AppText>
                      <AppText variant="caption" tone="secondary">
                        {ing.what_is_it}
                      </AppText>
                    </View>

                    {/* What does it do? */}
                    <View style={styles.qaBlock}>
                      <AppText variant="micro" tone="muted" style={{ fontWeight: '700' }}>
                        WHAT DOES IT DO?
                      </AppText>
                      <AppText variant="caption" tone="secondary">
                        {ing.what_it_does}
                      </AppText>
                    </View>

                    {/* Why might it matter to you? */}
                    {ing.why_it_matters_to_user ? (
                      <View style={[styles.qaBlock, styles.matterToYouBox, { backgroundColor: theme.colors.surfaceMuted }]}>
                        <AppText variant="micro" tone="accent" style={{ fontWeight: '700' }}>
                          WHY MIGHT IT MATTER TO YOU?
                        </AppText>
                        <AppText variant="caption" tone="primary">
                          {ing.why_it_matters_to_user}
                        </AppText>
                      </View>
                    ) : null}

                    {/* Precautions */}
                    {ing.precautions ? (
                      <View style={styles.ingPrecautionBox}>
                        <Ionicons name="information-circle-outline" size={14} color={theme.colors.warning} />
                        <AppText variant="micro" tone="secondary" style={{ flex: 1 }}>
                          {ing.precautions}
                        </AppText>
                      </View>
                    ) : null}

                    {/* Evidence links */}
                    {ing.evidence_urls.length > 0 ? (
                      <Pressable
                        onPress={() => void Linking.openURL(ing.evidence_urls[0])}
                        style={styles.evidenceLinkRow}
                      >
                        <Ionicons name="open-outline" size={13} color={theme.colors.accent} />
                        <AppText variant="micro" tone="accent" style={{ fontWeight: '600' }}>
                          Verified Clinical Study (PubMed)
                        </AppText>
                      </Pressable>
                    ) : null}

                    {ing.inci_name ? (
                      <AppText variant="micro" tone="muted" style={{ marginTop: 2 }}>
                        INCI: {ing.inci_name}
                      </AppText>
                    ) : null}
                  </View>
                ))
              : product.ingredients.map((ing) => (
                  <View
                    key={ing.id}
                    style={[
                      styles.ingredientItem,
                      { borderBottomColor: theme.colors.borderSubtle },
                    ]}
                  >
                    <View style={styles.ingHeader}>
                      <AppText variant="body" style={{ fontWeight: '600' }}>
                        {ing.name}
                      </AppText>
                      {ing.is_key_active ? (
                        <View style={[styles.activePill, { backgroundColor: theme.colors.accentSoft }]}>
                          <AppText variant="micro" tone="primary" style={{ fontWeight: '600' }}>
                            ACTIVE
                          </AppText>
                        </View>
                      ) : null}
                    </View>
                    <AppText variant="caption" tone="secondary">
                      Purpose: {ing.purpose}
                    </AppText>
                    {ing.inci_name ? (
                      <AppText variant="micro" tone="muted">
                        INCI: {ing.inci_name}
                      </AppText>
                    ) : null}
                  </View>
                ))}
          </View>
        </Card>

        {/* Section: Clinical & Evidence Sources */}
        {product.sources.length > 0 ? (
          <Card elevated style={styles.card}>
            <View style={styles.cardHeaderRow}>
              <Ionicons name="library-outline" size={20} color={theme.colors.info} />
              <AppText variant="title">Verified Evidence Sources</AppText>
            </View>
            {product.sources.map((src) => (
              <View key={src.id} style={styles.sourceBox}>
                <AppText variant="title" style={{ fontSize: 15 }}>
                  {src.title}
                </AppText>
                <AppText variant="caption" tone="muted">
                  {src.citation_reference}
                </AppText>
                {src.summary ? (
                  <AppText variant="caption" tone="secondary">
                    "{src.summary}"
                  </AppText>
                ) : null}
                {src.external_url ? (
                  <Pressable
                    onPress={() => void Linking.openURL(src.external_url!)}
                    style={styles.studyLink}
                  >
                    <AppText variant="caption" tone="accent" style={{ fontWeight: '600' }}>
                      Read PubMed Reference
                    </AppText>
                    <Ionicons name="open-outline" size={14} color={theme.colors.accent} />
                  </Pressable>
                ) : null}
              </View>
            ))}
          </Card>
        ) : null}

        {/* Section: Personalisation Feedback Loop */}
        <Card elevated style={styles.card}>
          <View style={styles.cardHeaderRow}>
            <Ionicons name="sparkles" size={18} color={theme.colors.accent} />
            <AppText variant="title">Help Mosi Learn</AppText>
          </View>
          <AppText variant="caption" tone="secondary">
            Is this formulation suitable for your current wellness preferences?
          </AppText>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 4 }}>
            {['Relevant to me', 'Not relevant', 'Already using similar', 'Avoid active'].map((txt) => (
              <TouchableOpacity
                key={txt}
                onPress={() => {
                  void api.submitRecommendationFeedback(product.id, txt.toLowerCase().replace(/ /g, '_')).catch(() => {});
                }}
                style={[
                  styles.feedbackPill,
                  { borderColor: theme.colors.border, backgroundColor: theme.colors.surfaceMuted },
                ]}
              >
                <AppText variant="caption" tone="secondary">
                  {txt}
                </AppText>
              </TouchableOpacity>
            ))}
          </View>
        </Card>
      </ScrollView>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  navBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
  },
  navBtn: {
    padding: Spacing.xs,
  },
  navTitle: {
    flex: 1,
    textAlign: 'center',
    fontWeight: '600',
  },
  scrollContent: {
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md,
    gap: Spacing.md,
    paddingBottom: 60,
  },
  badgeRow: {
    flexDirection: 'row',
    gap: Spacing.xs,
    flexWrap: 'wrap',
  },
  badge: {
    paddingHorizontal: Spacing.sm,
    paddingVertical: 3,
    borderRadius: Radii.pill,
  },
  primaryActionRow: {
    flexDirection: 'row',
    gap: Spacing.sm,
    alignItems: 'center',
  },
  orderBtn: {
    width: 52,
    height: 52,
    borderRadius: Radii.pill,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  card: {
    gap: Spacing.sm,
  },
  whyMosiCard: {
    borderLeftWidth: 4,
    borderLeftColor: '#EFA16E',
  },
  collapsibleHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  cardHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
  },
  whyMosiBody: {
    gap: Spacing.sm,
    paddingTop: Spacing.xs,
  },
  highlightBox: {
    padding: Spacing.sm,
    borderRadius: Radii.sm,
  },
  infoRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
  },
  bulletRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  bulletDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  limitationBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 6,
    backgroundColor: '#F7F7F7',
    padding: Spacing.sm,
    borderRadius: Radii.sm,
  },
  warningAlertBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    backgroundColor: '#FFF5F5',
    borderWidth: 1,
    borderColor: '#FEB2B2',
    padding: Spacing.sm,
    borderRadius: Radii.sm,
  },
  dosageCallout: {
    padding: Spacing.sm,
    borderRadius: Radii.md,
  },
  ingredientList: {
    gap: Spacing.sm,
  },
  ingredientItem: {
    paddingBottom: Spacing.sm,
    borderBottomWidth: 1,
    gap: 2,
  },
  enhancedIngredientItem: {
    paddingBottom: Spacing.md,
    borderBottomWidth: 1,
    gap: 6,
  },
  ingHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  concentrationBadge: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: Radii.pill,
  },
  qaBlock: {
    gap: 2,
  },
  matterToYouBox: {
    padding: 8,
    borderRadius: Radii.sm,
  },
  ingPrecautionBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingTop: 2,
  },
  evidenceLinkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingTop: 4,
  },
  feedbackPill: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: Radii.pill,
    borderWidth: 1,
  },
  activePill: {
    paddingHorizontal: Spacing.xs,
    paddingVertical: 1,
    borderRadius: Radii.pill,
  },
  sourceBox: {
    gap: 4,
    paddingTop: Spacing.xs,
  },
  studyLink: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 4,
  },
  centerState: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.md,
    paddingHorizontal: Spacing.xl,
    textAlign: 'center',
  },
});
