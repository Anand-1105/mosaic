import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';

import { Mosi } from '../../src/components/mosi';
import { AppText, Card, ScreenContainer } from '../../src/components/ui';
import { api } from '../../src/services/apiClient';
import { Radii, Spacing, Typography, useTheme } from '../../src/theme';
import type { Brand, ProductSummary } from '../../src/types/api';

const CATEGORIES = ['All', 'Hair Care', 'Skin & Glow', 'Daily Nutrition', 'Kids Nutrition'];

export default function DiscoverTabScreen() {
  const { theme } = useTheme();

  const [brands, setBrands] = useState<Brand[]>([]);
  const [products, setProducts] = useState<ProductSummary[]>([]);
  const [selectedBrand, setSelectedBrand] = useState<string | null>(null);
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [showSavedOnly, setShowSavedOnly] = useState(false);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const fetchCatalogue = useCallback(async () => {
    try {
      const [brandData, productData] = await Promise.all([
        api.getBrands(),
        api.getProducts({
          brand_id: selectedBrand || undefined,
          category: selectedCategory !== 'All' ? selectedCategory : undefined,
          search: searchQuery.trim() || undefined,
          saved_only: showSavedOnly,
        }),
      ]);
      setBrands(brandData);
      setProducts(productData);
    } catch {
      // offline fallback handles it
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
      setProducts((prev) =>
        prev.map((p) => (p.id === id ? { ...p, is_saved: result.is_saved } : p))
      );
    } catch {
      // handle error
    }
  };

  return (
    <ScreenContainer mode="themed" padded={false}>
      <View style={styles.topHeader}>
        <View style={styles.titleRow}>
          <View>
            <AppText variant="caption" tone="secondary">
              Verified Catalogue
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

      {/* Product List */}
      {loading ? (
        <View style={styles.loadingState}>
          <ActivityIndicator color={theme.colors.accent} size="large" />
          <AppText variant="caption" tone="secondary">
            Loading verified catalogue...
          </AppText>
        </View>
      ) : products.length === 0 ? (
        <View style={styles.emptyState}>
          <Mosi state="thinking" size="md" variant="themed" />
          <AppText variant="title">No products match this filter</AppText>
          <AppText variant="caption" tone="secondary">
            Try adjusting your search terms or clearing the brand filter.
          </AppText>
        </View>
      ) : (
        <FlatList
          data={products}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
          renderItem={({ item }) => (
            <Card elevated style={styles.productCard}>
              <Pressable
                onPress={() => router.push(`/product/${item.id}` as never)}
                style={styles.cardPressable}
              >
                <View style={styles.cardTopRow}>
                  <View style={[styles.brandBadge, { backgroundColor: theme.colors.surfaceMuted }]}>
                    <AppText variant="micro" tone="secondary" style={{ fontWeight: '600' }}>
                      {item.brand_name.toUpperCase()} · {item.category}
                    </AppText>
                  </View>
                  <Pressable
                    onPress={() => void handleToggleSave(item.id)}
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

                <AppText variant="title" style={{ marginTop: 4 }}>
                  {item.title}
                </AppText>
                {item.subtitle ? (
                  <AppText variant="caption" tone="secondary" numberOfLines={2}>
                    {item.subtitle}
                  </AppText>
                ) : null}

                <View style={styles.cardFooter}>
                  <AppText variant="micro" tone="accent" style={{ fontWeight: '600' }}>
                    {item.frequency_recommendation.toUpperCase()} GUIDANCE
                  </AppText>
                  <View style={styles.viewLink}>
                    <AppText variant="caption" tone="secondary">
                      Details
                    </AppText>
                    <Ionicons name="chevron-forward" size={14} color={theme.colors.textMuted} />
                  </View>
                </View>
              </Pressable>
            </Card>
          )}
        />
      )}
    </ScreenContainer>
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
  listContent: {
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md,
    gap: Spacing.md,
    paddingBottom: 110,
  },
  productCard: {
    padding: Spacing.md,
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
  cardFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: Spacing.xs,
  },
  viewLink: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
});
