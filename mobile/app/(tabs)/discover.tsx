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
  TouchableOpacity,
  View,
} from 'react-native';

import { Mosi } from '../../src/components/mosi';
import { AppText, Button, Card, ScreenContainer } from '../../src/components/ui';
import { api } from '../../src/services/apiClient';
import { Radii, Spacing, Typography, useTheme } from '../../src/theme';
import type {
  Brand,
  DiscoverSuitedResponse,
  ScanHistoryItem,
  SuitedProductItem,
} from '../../src/types/api';

const MAIN_CATEGORIES = ['All', 'Skincare', 'Haircare', 'Nutrition'];
const SUBCATEGORIES: Record<string, string[]> = {
  All: ['All Types', 'Serums', 'Cleansers', 'Moisturisers', 'Oils & Tonics', 'Gummies & Mixes'],
  Skincare: ['All Skincare', 'Serums', 'Cleansers', 'Moisturisers', 'Sunscreens'],
  Haircare: ['All Haircare', 'Hair Serums', 'Shampoos', 'Oils & Tonics', 'Scalp Care'],
  Nutrition: ['All Nutrition', 'Gummies', 'Daily Powders', 'Effervescent Tabs'],
};

export default function DiscoverTabScreen() {
  const { theme } = useTheme();

  const [sourceTab, setSourceTab] = useState<'catalogue' | 'scans'>('catalogue');
  const [brands, setBrands] = useState<Brand[]>([]);
  const [suitedData, setSuitedData] = useState<DiscoverSuitedResponse | null>(null);
  const [recentScans, setRecentScans] = useState<ScanHistoryItem[]>([]);
  const [selectedBrand, setSelectedBrand] = useState<string | null>(null);
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [selectedSubcategory, setSelectedSubcategory] = useState<string>('All Types');
  const [searchQuery, setSearchQuery] = useState('');
  const [showSavedOnly, setShowSavedOnly] = useState(false);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isCachedView, setIsCachedView] = useState(false);

  useEffect(() => {
    let active = true;
    void Promise.all([
      api.getBrands().catch(() => []),
      api.getScanHistory().catch(() => ({ items: [], total: 0 })),
    ]).then(([brandsData, scansData]) => {
      if (active) {
        setBrands(brandsData);
        setRecentScans(scansData.items);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  const fetchCatalogue = useCallback(async () => {
    try {
      setErrorMessage(null);
      const catFilter = selectedCategory !== 'All' ? selectedCategory.toLowerCase() : undefined;
      const subFilter =
        selectedSubcategory && !selectedSubcategory.startsWith('All')
          ? selectedSubcategory.toLowerCase()
          : undefined;

      const suitedRes = await api.getDiscoverSuited({
        brand_id: selectedBrand || undefined,
        category: catFilter,
        search: (searchQuery.trim() || subFilter) || undefined,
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
  }, [selectedBrand, selectedCategory, selectedSubcategory, searchQuery, showSavedOnly]);

  useEffect(() => {
    setLoading(true);
    const timer = setTimeout(() => {
      void fetchCatalogue();
    }, 250);
    return () => clearTimeout(timer);
  }, [fetchCatalogue]);

  const onRefresh = () => {
    setRefreshing(true);
    void Promise.all([
      fetchCatalogue(),
      api.getScanHistory().then((res) => setRecentScans(res.items)).catch(() => {}),
    ]);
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
      // error handled silently
    }
  };

  const handleClearAllFilters = () => {
    setSelectedBrand(null);
    setSelectedCategory('All');
    setSelectedSubcategory('All Types');
    setSearchQuery('');
    setShowSavedOnly(false);
  };

  const bestSuited = suitedData?.best_suited || [];
  const otherProducts = suitedData?.other_products || [];
  const hasActiveFilters = Boolean(
    selectedBrand || selectedCategory !== 'All' || searchQuery.trim() || showSavedOnly || !selectedSubcategory.startsWith('All')
  );

  return (
    <ScreenContainer mode="themed" padded={false}>
      {/* Top Header */}
      <View style={styles.topHeader}>
        <View style={styles.titleRow}>
          <View>
            <AppText variant="caption" tone="secondary">
              Product Intelligence & Formulations
            </AppText>
            <AppText variant="h1">Discover</AppText>
          </View>
          <View style={styles.headerActionRow}>
            {hasActiveFilters ? (
              <Pressable onPress={handleClearAllFilters} hitSlop={8} style={styles.clearBtn}>
                <AppText variant="micro" tone="accent" style={{ fontWeight: '600' }}>
                  Reset Filters
                </AppText>
              </Pressable>
            ) : null}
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
        </View>

        {/* Source Segregation Segmented Tabs */}
        <View style={[styles.sourceSegmentRow, { backgroundColor: theme.colors.surfaceMuted }]}>
          <Pressable
            onPress={() => setSourceTab('catalogue')}
            style={[
              styles.sourceSegmentBtn,
              sourceTab === 'catalogue' && {
                backgroundColor: theme.colors.surface,
                shadowColor: '#000',
                shadowOffset: { width: 0, height: 1 },
                shadowOpacity: 0.1,
                shadowRadius: 2,
                elevation: 2,
              },
            ]}
          >
            <Ionicons
              name="shield-checkmark"
              size={13}
              color={sourceTab === 'catalogue' ? theme.colors.accent : theme.colors.textMuted}
            />
            <AppText
              variant="caption"
              style={{
                fontWeight: sourceTab === 'catalogue' ? '700' : '500',
                color: sourceTab === 'catalogue' ? theme.colors.textPrimary : theme.colors.textMuted,
              }}
            >
              Verified Mosaic Catalogue
            </AppText>
          </Pressable>

          <Pressable
            onPress={() => setSourceTab('scans')}
            style={[
              styles.sourceSegmentBtn,
              sourceTab === 'scans' && {
                backgroundColor: theme.colors.surface,
                shadowColor: '#000',
                shadowOffset: { width: 0, height: 1 },
                shadowOpacity: 0.1,
                shadowRadius: 2,
                elevation: 2,
              },
            ]}
          >
            <Ionicons
              name="scan-outline"
              size={13}
              color={sourceTab === 'scans' ? theme.colors.accent : theme.colors.textMuted}
            />
            <AppText
              variant="caption"
              style={{
                fontWeight: sourceTab === 'scans' ? '700' : '500',
                color: sourceTab === 'scans' ? theme.colors.textPrimary : theme.colors.textMuted,
              }}
            >
              Saved External Scans ({recentScans.length})
            </AppText>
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
            placeholder="Search ingredients (e.g. Niacinamide, Redensyl, Zinc)..."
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
          {MAIN_CATEGORIES.map((cat) => {
            const active = selectedCategory === cat;
            return (
              <Pressable
                key={cat}
                onPress={() => {
                  setSelectedCategory(cat);
                  setSelectedSubcategory(SUBCATEGORIES[cat]?.[0] || 'All Types');
                }}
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
                  style={{ fontWeight: active ? '700' : '400' }}
                >
                  {cat}
                </AppText>
              </Pressable>
            );
          })}
        </View>

        {/* Subcategory Chips Row */}
        {SUBCATEGORIES[selectedCategory] ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.subcatScroll}>
            {SUBCATEGORIES[selectedCategory].map((sub) => {
              const isSelected = selectedSubcategory === sub;
              return (
                <Pressable
                  key={sub}
                  onPress={() => setSelectedSubcategory(sub)}
                  style={[
                    styles.subcatChip,
                    {
                      backgroundColor: isSelected ? theme.colors.accentSoft : theme.colors.surfaceMuted,
                      borderColor: isSelected ? theme.colors.accent : theme.colors.border,
                    },
                  ]}
                >
                  <AppText
                    variant="micro"
                    style={{
                      fontWeight: isSelected ? '700' : '500',
                      color: isSelected ? theme.colors.textPrimary : theme.colors.textSecondary,
                    }}
                  >
                    {sub}
                  </AppText>
                </Pressable>
              );
            })}
          </ScrollView>
        ) : null}
      </View>

      {/* Main Content Area */}
      {isCachedView ? (
        <View style={{ backgroundColor: theme.colors.surfaceMuted, paddingHorizontal: Spacing.lg, paddingVertical: 6 }}>
          <AppText variant="micro" tone="secondary">
            Offline mode · Showing previously cached catalogue data.
          </AppText>
        </View>
      ) : null}

      {/* VIEW A: SAVED EXTERNAL SCANS */}
      {sourceTab === 'scans' ? (
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
        >
          <View style={styles.sectionHeader}>
            <View>
              <AppText variant="h2">Saved External Scans</AppText>
              <AppText variant="caption" tone="secondary">
                Labels analyzed with Universal AI Scanner (OCR claims, not catalogue inventory)
              </AppText>
            </View>
            <Button
              label="New Scan"
              variant="secondary"
              onPress={() => router.push('/(tabs)/scan' as never)}
            />
          </View>

          {recentScans.length === 0 ? (
            <Card elevated style={styles.emptyCard}>
              <Ionicons name="scan-circle-outline" size={36} color={theme.colors.textMuted} />
              <AppText variant="title">No Scanned Products Saved</AppText>
              <AppText variant="caption" tone="secondary" style={{ textAlign: 'center' }}>
                Use the camera to scan external skincare, haircare, or nutrition bottles to inspect ingredients.
              </AppText>
              <Button label="Open Scanner" onPress={() => router.push('/(tabs)/scan' as never)} />
            </Card>
          ) : (
            <View style={styles.scansList}>
              {recentScans.map((item) => (
                <Card key={item.id} elevated style={styles.scanCard}>
                  <View style={styles.cardTopRow}>
                    <View style={[styles.badge, { backgroundColor: '#FFFBEB', borderColor: '#D97706', borderWidth: 1 }]}>
                      <Ionicons name="scan-outline" size={11} color="#D97706" />
                      <AppText variant="micro" style={{ color: '#92400E', fontWeight: '700' }}>
                        EXTERNAL SCAN · {item.category.toUpperCase()}
                      </AppText>
                    </View>
                    <AppText variant="micro" tone="muted">
                      {new Date(item.scan_timestamp).toLocaleDateString([], { month: 'short', day: 'numeric' })}
                    </AppText>
                  </View>

                  <AppText variant="title" style={{ marginTop: 4 }}>
                    {item.product_name || 'Scanned Label'}
                  </AppText>
                  <AppText variant="caption" tone="secondary">
                    {item.brand_name || 'External Manufacturer'}
                    {item.subcategory ? ` · ${item.subcategory}` : ''}
                  </AppText>

                  {/* Compatibility Snippet if available */}
                  {item.compatibility_result?.explanation ? (
                    <View style={[styles.reasonBox, { backgroundColor: theme.colors.surfaceMuted, marginTop: Spacing.xs }]}>
                      <AppText variant="caption" tone="primary" numberOfLines={2}>
                        {item.compatibility_result.explanation}
                      </AppText>
                    </View>
                  ) : null}

                  <View style={[styles.cardFooter, { marginTop: Spacing.xs }]}>
                    <Button
                      label="Inspect in Scanner"
                      variant="secondary"
                      onPress={() => router.push('/(tabs)/scan' as never)}
                      style={{ alignSelf: 'flex-start' }}
                    />
                  </View>
                </Card>
              ))}
            </View>
          )}
        </ScrollView>
      ) : loading ? (
        <View style={styles.loadingState}>
          <ActivityIndicator color={theme.colors.accent} size="large" />
          <AppText variant="caption" tone="secondary">
            Ranking verified catalogue items based on your assessment...
          </AppText>
        </View>
      ) : errorMessage ? (
        <View style={styles.errorState}>
          <AppText variant="title" style={{ color: theme.colors.error }}>
            Catalogue Unavailable
          </AppText>
          <AppText variant="caption" tone="secondary" style={{ textAlign: 'center' }}>
            {errorMessage}
          </AppText>
          <Button label="Retry" variant="secondary" onPress={onRefresh} style={{ marginTop: Spacing.sm }} />
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
        >
          {/* 1. MOSI-ASSISTED DISCOVERY CALLOUT */}
          <Card elevated style={styles.mosiDiscoveryCard}>
            <View style={styles.mosiRow}>
              <Mosi state="greeting" size="sm" variant="themed" />
              <View style={{ flex: 1, gap: 2 }}>
                <AppText variant="title" style={{ fontWeight: '700' }}>
                  Ask Mosi about Ingredients
                </AppText>
                <AppText variant="caption" tone="secondary">
                  Looking for something specific? Ask Mosi to compare products or verify compatibility with your routine.
                </AppText>
              </View>
            </View>
            <View style={styles.mosiPromptsRow}>
              <TouchableOpacity
                onPress={() =>
                  router.push({
                    pathname: '/assistant',
                    params: { initialQuery: 'What ingredients should I look for to support my skin barrier?' },
                  } as never)
                }
                style={[styles.mosiPromptChip, { backgroundColor: theme.colors.surfaceMuted }]}
              >
                <AppText variant="micro" style={{ fontWeight: '600' }}>What actives match my profile?</AppText>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() =>
                  router.push({
                    pathname: '/assistant',
                    params: { initialQuery: 'Find a morning serum that pairs safely with my routine.' },
                  } as never)
                }
                style={[styles.mosiPromptChip, { backgroundColor: theme.colors.surfaceMuted }]}
              >
                <AppText variant="micro" style={{ fontWeight: '600' }}>Find routine-compatible serum</AppText>
              </TouchableOpacity>
            </View>
          </Card>

          {/* 2. BEST SUITED FOR YOU SECTION */}
          {bestSuited.length > 0 ? (
            <View style={styles.sectionWrap}>
              <View style={styles.sectionHeader}>
                <View>
                  <AppText variant="h2">Best suited for you</AppText>
                  <AppText variant="caption" tone="secondary">
                    Ranked by primary concern, biological profile & brand preference
                  </AppText>
                </View>
              </View>

              <FlatList
                horizontal
                data={bestSuited}
                keyExtractor={(item) => `best-${item.product_id}`}
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.horizontalList}
                renderItem={({ item }) => (
                  <View style={styles.horizontalCardWrap}>
                    <ProductCardItem
                      item={item}
                      isBestSuited={true}
                      onPress={() => router.push(`/product/${item.product_id}` as never)}
                      onToggleSave={() => void handleToggleSave(item.product_id)}
                    />
                  </View>
                )}
              />
            </View>
          ) : null}

          {/* 3. BROWSE ALL CATALOGUE PRODUCTS */}
          <View style={styles.sectionHeader}>
            <View>
              <AppText variant="h2">
                {bestSuited.length > 0 ? 'Explore Catalogue' : 'All Verified Products'}
              </AppText>
              <AppText variant="caption" tone="secondary">
                {otherProducts.length} verified formulation{otherProducts.length === 1 ? '' : 's'}
              </AppText>
            </View>
          </View>

          {otherProducts.length === 0 && bestSuited.length === 0 ? (
            <View style={styles.emptyCatalogue}>
              <Mosi state="thinking" size="md" variant="themed" />
              <AppText variant="title">No matching formulations</AppText>
              <AppText variant="caption" tone="secondary" style={{ textAlign: 'center' }}>
                Try adjusting your active filters or clear search terms to see the full range of Mosaic products.
              </AppText>
              <Button label="Clear All Filters" variant="secondary" onPress={handleClearAllFilters} />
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

        <AppText variant="title" style={{ marginTop: 2, fontSize: 16 }}>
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
            <AppText variant="micro" tone="accent" style={{ fontWeight: '700' }}>
              View Details →
            </AppText>
          </View>
        </View>
      </Pressable>
    </Card>
  );
}

const styles = StyleSheet.create({
  topHeader: {
    paddingHorizontal: Spacing.lg,
    paddingTop: Spacing.md,
    gap: Spacing.sm,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  headerActionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
  },
  clearBtn: {
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  savedFilterBtn: {
    width: 38,
    height: 38,
    borderRadius: Radii.pill,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sourceSegmentRow: {
    flexDirection: 'row',
    padding: 3,
    borderRadius: Radii.pill,
  },
  sourceSegmentBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 7,
    borderRadius: Radii.pill,
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: Radii.pill,
    paddingHorizontal: Spacing.md,
    height: 44,
    gap: Spacing.xs,
  },
  searchInput: {
    flex: 1,
    fontSize: Typography.sizes.caption,
  },
  brandRow: {
    flexDirection: 'row',
    gap: Spacing.xs,
    flexWrap: 'wrap',
  },
  brandPill: {
    borderWidth: 1,
    borderRadius: Radii.pill,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  categoryRow: {
    flexDirection: 'row',
    gap: Spacing.md,
    paddingTop: Spacing.xxs,
  },
  catPill: {
    paddingBottom: Spacing.xs,
  },
  subcatScroll: {
    gap: Spacing.xs,
    paddingVertical: 2,
  },
  subcatChip: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: Radii.pill,
    borderWidth: 1,
  },
  scrollContent: {
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md,
    gap: Spacing.lg,
    paddingBottom: 90,
  },
  mosiDiscoveryCard: {
    padding: Spacing.md,
    gap: Spacing.xs,
  },
  mosiRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  mosiPromptsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.xs,
    paddingTop: Spacing.xxs,
  },
  mosiPromptChip: {
    paddingHorizontal: Spacing.sm,
    paddingVertical: 6,
    borderRadius: Radii.pill,
  },
  sectionWrap: {
    gap: Spacing.sm,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  horizontalList: {
    gap: Spacing.md,
    paddingVertical: 2,
  },
  horizontalCardWrap: {
    width: 290,
  },
  otherGrid: {
    gap: Spacing.md,
  },
  productCard: {
    padding: Spacing.md,
    borderRadius: Radii.lg,
  },
  bestSuitedCardBorder: {
    borderWidth: 1.5,
    borderColor: '#EFA16E',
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
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: Radii.pill,
  },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: Radii.pill,
  },
  matchBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: Radii.pill,
    alignSelf: 'flex-start',
  },
  reasonBox: {
    padding: Spacing.xs,
    borderRadius: Radii.sm,
  },
  warningBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#FFF5F5',
    padding: Spacing.xs,
    borderRadius: Radii.sm,
  },
  cardFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 2,
  },
  tagPill: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: Radii.pill,
  },
  viewLink: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  scansList: {
    gap: Spacing.sm,
  },
  scanCard: {
    padding: Spacing.md,
    gap: Spacing.xxs,
  },
  loadingState: {
    paddingVertical: 80,
    alignItems: 'center',
    gap: Spacing.sm,
  },
  errorState: {
    paddingVertical: 60,
    alignItems: 'center',
    gap: Spacing.xs,
    paddingHorizontal: Spacing.xl,
  },
  emptyCatalogue: {
    paddingVertical: 40,
    alignItems: 'center',
    gap: Spacing.sm,
    paddingHorizontal: Spacing.lg,
  },
  emptyCard: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.sm,
    padding: Spacing.xl,
  },
});
