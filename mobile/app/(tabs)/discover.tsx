import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';

import { Mosi } from '../../src/components/mosi';
import { AppText, Button, Card, ScreenContainer } from '../../src/components/ui';
import { api } from '../../src/services/apiClient';
import { Radii, Spacing, Typography, useTheme } from '../../src/theme';
import type { Brand, DiscoverSuitedResponse, SuitedProductItem } from '../../src/types/api';

const CATEGORIES = ['All', 'Hair Care', 'Skin & Glow', 'Daily Nutrition', 'Kids Nutrition'];

export default function DiscoverTabScreen() {
  const { theme } = useTheme();

  const [brands, setBrands] = useState<Brand[]>([]);
  const [suitedData, setSuitedData] = useState<DiscoverSuitedResponse | null>(null);
  const [selectedBrand, setSelectedBrand] = useState<string | null>(null);
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [showSavedOnly, setShowSavedOnly] = useState(false);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isCachedView, setIsCachedView] = useState(false);

  // Load brands once on mount (prevents redundant API calls on search keystrokes)
  useEffect(() => {
    let active = true;
    void api.getBrands().then((data) => {
      if (active) setBrands(data);
    }).catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const fetchCatalogue = useCallback(async () => {
    try {
      setErrorMessage(null);
      const suitedRes = await api.getDiscoverSuited({
        brand_id: selectedBrand || undefined,
        category: selectedCategory !== 'All' ? selectedCategory : undefined,
        search: searchQuery.trim() || undefined,
        saved_only: showSavedOnly,
      });
      setSuitedData(suitedRes);
      setIsCachedView(api.getNetworkState().isUsingCachedData);
    } catch (err: any) {
      setErrorMessage(err?.message || 'Unable to load product catalogue.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [selectedBrand, selectedCategory, searchQuery, showSavedOnly]);

  useEffect(() => {
    setLoading(true);
    const timer = setTimeout(() => {
      void fetchCatalogue();
    }, 250);
    return () => clearTimeout(timer);
  }, [fetchCatalogue]);

  const onRefresh = () => {
    setRefreshing(true);
    void fetchCatalogue();
  };

  const handleToggleSave = async (id: string) => {
    try {
      const result = await api.toggleSaveProduct(id);
      setSuitedData((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          best_suited: prev.best_suited.map((p) =>
            p.product_id === id ? { ...p, is_saved: result.is_saved } : p
          ),
          other_products: prev.other_products.map((p) =>
            p.product_id === id ? { ...p, is_saved: result.is_saved } : p
          ),
        };
      });
    } catch {
      // handle error
    }
  };

  const bestSuited = suitedData?.best_suited || [];
  const otherProducts = suitedData?.other_products || [];
  const hasAssessment = suitedData?.has_assessment ?? false;
  const isComplete = suitedData?.is_assessment_complete ?? false;

  return (
    <ScreenContainer mode="themed" padded={false}>
      <View style={styles.topHeader}>
        <View style={styles.titleRow}>
          <View>
            <AppText variant="caption" tone="secondary">
              Verified Catalogue & Intelligence
            </AppText>
            <AppText variant="h1">Discover</AppText>
          </View>
          <Pressable
            onPress={() => setShowSavedOnly((prev) => !prev)}
            accessibilityRole="button"
            accessibilityLabel={showSavedOnly ? 'Show all products' : 'Show saved products'}
            style={[
              styles.savedFilterBtn,
              {
                backgroundColor: showSavedOnly ? theme.colors.accent : theme.colors.surfaceMuted,
                borderColor: theme.colors.border,
              },
            ]}
          >
            <Ionicons
              name={showSavedOnly ? 'bookmark' : 'bookmark-outline'}
              size={18}
              color={showSavedOnly ? theme.colors.onAccent : theme.colors.textPrimary}
            />
          </Pressable>
        </View>

        {/* Live Search Bar */}
        <View
          style={[
            styles.searchBar,
            { backgroundColor: theme.colors.surface, borderColor: theme.colors.border },
          ]}
        >
          <Ionicons name="search" size={18} color={theme.colors.textMuted} />
          <TextInput
            value={searchQuery}
            onChangeText={setSearchQuery}
            placeholder="Search ingredients, actives, or concerns..."
            placeholderTextColor={theme.colors.textMuted}
            style={[styles.searchInput, { color: theme.colors.textPrimary }]}
            returnKeyType="search"
          />
          {searchQuery ? (
            <Pressable onPress={() => setSearchQuery('')} hitSlop={8}>
              <Ionicons name="close-circle" size={18} color={theme.colors.textMuted} />
            </Pressable>
          ) : null}
        </View>

        {/* Brand Filter Pills */}
        <View style={styles.brandRow}>
          <Pressable
            onPress={() => setSelectedBrand(null)}
            style={[
              styles.brandPill,
              {
                backgroundColor: selectedBrand === null ? theme.colors.accent : theme.colors.surface,
                borderColor: selectedBrand === null ? theme.colors.accent : theme.colors.border,
              },
            ]}
          >
            <AppText
              variant="caption"
              style={{
                color: selectedBrand === null ? theme.colors.onAccent : theme.colors.textPrimary,
                fontWeight: '600',
              }}
            >
              All Brands
            </AppText>
          </Pressable>

          {brands.map((b) => {
            const isSelected = selectedBrand === b.id;
            return (
              <Pressable
                key={b.id}
                onPress={() => setSelectedBrand(b.id)}
                style={[
                  styles.brandPill,
                  {
                    backgroundColor: isSelected ? theme.colors.accent : theme.colors.surface,
                    borderColor: isSelected ? theme.colors.accent : theme.colors.border,
                  },
                ]}
              >
                <AppText
                  variant="caption"
                  style={{
                    color: isSelected ? theme.colors.onAccent : theme.colors.textPrimary,
                    fontWeight: '600',
                  }}
                >
                  {b.name}
                </AppText>
              </Pressable>
            );
          })}
        </View>

        {/* Category Carousel Pills */}
        <View style={styles.categoryRow}>
          {CATEGORIES.map((cat) => {
            const active = selectedCategory === cat;
            return (
              <Pressable
                key={cat}
                onPress={() => setSelectedCategory(cat)}
                style={[
                  styles.catPill,
                  {
                    borderBottomColor: active ? theme.colors.accent : 'transparent',
                    borderBottomWidth: 2,
                  },
                ]}
              >
                <AppText
                  variant="caption"
                  tone={active ? 'primary' : 'muted'}
                  style={{ fontWeight: active ? '600' : '400' }}
                >
                  {cat}
                </AppText>
              </Pressable>
            );
          })}
        </View>
      </View>

      {/* Main Content Area */}
      {isCachedView ? (
        <View style={{ backgroundColor: theme.colors.surfaceMuted, paddingHorizontal: Spacing.lg, paddingVertical: 6 }}>
          <AppText variant="micro" tone="secondary">
            Offline mode · Showing previously cached catalogue data.
          </AppText>
        </View>
      ) : null}

      {loading ? (
        <View style={styles.loadingState}>
          <ActivityIndicator color={theme.colors.accent} size="large" />
          <AppText variant="caption" tone="secondary">
            Matching verified catalogue with your profile...
          </AppText>
        </View>
      ) : errorMessage && bestSuited.length === 0 && otherProducts.length === 0 ? (
        <View style={styles.emptyState}>
          <Mosi state="confused" size="md" variant="themed" />
          <AppText variant="title">Could not load catalogue</AppText>
          <AppText variant="caption" tone="secondary" style={{ textAlign: 'center' }}>
            {errorMessage}
          </AppText>
          <Button label="Retry" variant="secondary" onPress={onRefresh} />
        </View>
      ) : bestSuited.length === 0 && otherProducts.length === 0 ? (
        <View style={styles.emptyState}>
          <Mosi state="thinking" size="md" variant="themed" />
          <AppText variant="title">No products match this filter</AppText>
          <AppText variant="caption" tone="secondary">
            Try adjusting your search terms or clearing the brand filter.
          </AppText>
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
        >
          {/* SECTION 1: BEST SUITED FOR YOU */}
          <View style={styles.sectionHeader}>
            <View style={styles.sectionTitleRow}>
              <Ionicons name="sparkles" size={18} color={theme.colors.accent} />
              <AppText variant="title" style={{ fontWeight: '700' }}>
                Best suited for you
              </AppText>
            </View>
            <AppText variant="caption" tone="secondary">
              {hasAssessment
                ? isComplete
                  ? 'Ranked using your verified diagnostic assessment and routine compatibility.'
                  : 'Qualified recommendations based on your preliminary answers.'
                : 'Complete Mosi’s assessment to unlock personalized recommendations.'}
            </AppText>
          </View>

          {!hasAssessment ? (
            <Card elevated style={styles.assessmentPromptCard}>
              <View style={styles.promptContent}>
                <Mosi state="greeting" size="sm" variant="themed" />
                <View style={{ flex: 1, gap: 2 }}>
                  <AppText variant="body" style={{ fontWeight: '600' }}>
                    Personalize Your Recommendations
                  </AppText>
                  <AppText variant="caption" tone="secondary">
                    Answer 3 quick questions about your skin, scalp, and wellness routine so Mosi can rank products deterministically.
                  </AppText>
                </View>
              </View>
              <Button
                label="Start Mosi Assessment"
                variant="primary"
                onPress={() => router.push('/(onboarding)/personalisation' as never)}
              />
            </Card>
          ) : bestSuited.length === 0 ? (
            <Card elevated style={styles.noBestSuitedCard}>
              <AppText variant="caption" tone="secondary">
                No high-match products for this filter view. Check Explore Other Products below or broaden your filters.
              </AppText>
            </Card>
          ) : (
            <View style={styles.suitedGrid}>
              {bestSuited.map((item) => (
                <ProductCardItem
                  key={`best-${item.product_id}`}
                  item={item}
                  isBestSuited
                  onPress={() => router.push(`/product/${item.product_id}` as never)}
                  onToggleSave={() => void handleToggleSave(item.product_id)}
                />
              ))}
            </View>
          )}

          {/* SECTION 2: EXPLORE OTHER PRODUCTS */}
          <View style={[styles.sectionHeader, { marginTop: Spacing.xl }]}>
            <View style={styles.sectionTitleRow}>
              <Ionicons name="grid-outline" size={18} color={theme.colors.textPrimary} />
              <AppText variant="title" style={{ fontWeight: '700' }}>
                Explore other products
              </AppText>
            </View>
            <AppText variant="caption" tone="secondary">
              Verified formulations from across the Mosaic SmartCare catalogue.
            </AppText>
          </View>

          {otherProducts.length === 0 ? (
            <View style={{ paddingVertical: Spacing.md }}>
              <AppText variant="caption" tone="muted">
                All matching products are displayed in your personalized section above.
              </AppText>
            </View>
          ) : (
            <View style={styles.otherGrid}>
              {otherProducts.map((item) => (
                <ProductCardItem
                  key={`other-${item.product_id}`}
                  item={item}
                  isBestSuited={false}
                  onPress={() => router.push(`/product/${item.product_id}` as never)}
                  onToggleSave={() => void handleToggleSave(item.product_id)}
                />
              ))}
            </View>
          )}
        </ScrollView>
      )}
    </ScreenContainer>
  );
}

interface ProductCardItemProps {
  item: SuitedProductItem;
  isBestSuited: boolean;
  onPress: () => void;
  onToggleSave: () => void;
}

function ProductCardItem({ item, isBestSuited, onPress, onToggleSave }: ProductCardItemProps) {
  const { theme } = useTheme();

  return (
    <Card elevated style={[styles.productCard, isBestSuited && styles.bestSuitedCardBorder]}>
      <Pressable onPress={onPress} style={styles.cardPressable}>
        <View style={styles.cardTopRow}>
          <View style={[styles.brandBadge, { backgroundColor: theme.colors.surfaceMuted }]}>
            <AppText variant="micro" tone="secondary" style={{ fontWeight: '600' }}>
              {item.brand_name.toUpperCase()} · {item.category}
            </AppText>
          </View>
          <Pressable
            onPress={onToggleSave}
            hitSlop={10}
            accessibilityRole="button"
            accessibilityLabel={item.is_saved ? 'Remove saved product' : 'Save product'}
          >
            <Ionicons
              name={item.is_saved ? 'bookmark' : 'bookmark-outline'}
              size={20}
              color={item.is_saved ? theme.colors.accent : theme.colors.textMuted}
            />
          </Pressable>
        </View>

        {/* Personalized Match Badge */}
        {isBestSuited ? (
          <View style={[styles.matchBadge, { backgroundColor: theme.colors.accentSoft }]}>
            <Ionicons name="shield-checkmark" size={14} color={theme.colors.accent} />
            <AppText variant="micro" tone="primary" style={{ fontWeight: '700' }}>
              {item.compatibility_score}% COMPATIBLE · {item.match_label.toUpperCase()}
            </AppText>
          </View>
        ) : item.has_preference_conflict ? (
          <View style={[styles.matchBadge, { backgroundColor: '#FDE8E8' }]}>
            <Ionicons name="warning-outline" size={14} color="#C53030" />
            <AppText variant="micro" style={{ color: '#C53030', fontWeight: '600' }}>
              PREFERENCE CONFLICT
            </AppText>
          </View>
        ) : null}

        <AppText variant="title" style={{ marginTop: 2 }}>
          {item.title}
        </AppText>

        {/* Short Personalised Reason */}
        {item.short_personalized_reason ? (
          <View style={[styles.reasonBox, { backgroundColor: theme.colors.surfaceMuted }]}>
            <AppText variant="caption" tone="primary" numberOfLines={2}>
              {item.short_personalized_reason}
            </AppText>
          </View>
        ) : null}

        {/* Preference Warning Callout */}
        {item.preference_warning ? (
          <View style={styles.warningBox}>
            <Ionicons name="alert-circle-outline" size={14} color="#C53030" />
            <AppText variant="micro" style={{ color: '#C53030', flex: 1 }}>
              {item.preference_warning}
            </AppText>
          </View>
        ) : null}

        <View style={styles.cardFooter}>
          <View style={[styles.tagPill, { backgroundColor: theme.colors.surfaceMuted }]}>
            <AppText variant="micro" tone="secondary" style={{ fontWeight: '600' }}>
              {item.relevant_tag}
            </AppText>
          </View>
          <View style={styles.viewLink}>
            <AppText variant="caption" tone="secondary">
              View Formulation
            </AppText>
            <Ionicons name="chevron-forward" size={14} color={theme.colors.textMuted} />
          </View>
        </View>
      </Pressable>
    </Card>
  );
}

const styles = StyleSheet.create({
  topHeader: {
    paddingHorizontal: Spacing.lg,
    paddingTop: Spacing.sm,
    gap: Spacing.sm,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  savedFilterBtn: {
    width: 40,
    height: 40,
    borderRadius: Radii.pill,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: Radii.pill,
    paddingHorizontal: Spacing.md,
    height: 46,
    gap: Spacing.xs,
  },
  searchInput: {
    flex: 1,
    fontSize: Typography.sizes.body,
    paddingVertical: 0,
  },
  brandRow: {
    flexDirection: 'row',
    gap: Spacing.xs,
    flexWrap: 'wrap',
  },
  brandPill: {
    paddingHorizontal: Spacing.md,
    paddingVertical: 6,
    borderRadius: Radii.pill,
    borderWidth: 1,
  },
  categoryRow: {
    flexDirection: 'row',
    gap: Spacing.md,
    overflow: 'hidden',
    borderBottomWidth: 1,
    borderBottomColor: '#E2D8C8',
    paddingBottom: 2,
  },
  catPill: {
    paddingVertical: 4,
  },
  loadingState: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.sm,
  },
  emptyState: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.sm,
    paddingHorizontal: Spacing.xl,
    textAlign: 'center',
  },
  scrollContent: {
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md,
    paddingBottom: 120,
  },
  sectionHeader: {
    gap: 4,
    marginBottom: Spacing.sm,
  },
  sectionTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
  },
  assessmentPromptCard: {
    gap: Spacing.sm,
    padding: Spacing.md,
    marginBottom: Spacing.md,
  },
  promptContent: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  noBestSuitedCard: {
    padding: Spacing.md,
    marginBottom: Spacing.md,
  },
  suitedGrid: {
    gap: Spacing.md,
  },
  otherGrid: {
    gap: Spacing.md,
  },
  productCard: {
    padding: Spacing.md,
  },
  bestSuitedCardBorder: {
    borderLeftWidth: 4,
    borderLeftColor: '#EFA16E',
  },
  cardPressable: {
    gap: Spacing.xs,
  },
  cardTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  brandBadge: {
    paddingHorizontal: Spacing.sm,
    paddingVertical: 2,
    borderRadius: Radii.pill,
  },
  matchBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: Spacing.sm,
    paddingVertical: 3,
    borderRadius: Radii.sm,
    alignSelf: 'flex-start',
    marginTop: 2,
  },
  reasonBox: {
    paddingHorizontal: Spacing.sm,
    paddingVertical: 6,
    borderRadius: Radii.sm,
    marginVertical: 2,
  },
  warningBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#FFF5F5',
    padding: 6,
    borderRadius: Radii.sm,
  },
  cardFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: Spacing.xs,
  },
  tagPill: {
    paddingHorizontal: Spacing.sm,
    paddingVertical: 2,
    borderRadius: Radii.pill,
  },
  viewLink: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
});
