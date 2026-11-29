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
import type { ProductDetail } from '../../src/types/api';

export default function ProductDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { theme } = useTheme();

  const [product, setProduct] = useState<ProductDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const fetchDetails = async () => {
      if (!id) return;
      try {
        setLoading(true);
        const data = await api.getProductDetails(id);
        if (active) setProduct(data);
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
            Loading verified formulation...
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

        {/* Section: Verified Ingredients */}
        <Card elevated style={styles.card}>
          <View style={styles.cardHeaderRow}>
            <Ionicons name="flask-outline" size={20} color={theme.colors.accent} />
            <AppText variant="title">Key Actives & Ingredients ({product.ingredients.length})</AppText>
          </View>
          <View style={styles.ingredientList}>
            {product.ingredients.map((ing) => (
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
            {[
              { id: 'saved', label: 'Relevant to me' },
              { id: 'not_relevant', label: 'Not relevant' },
              { id: 'already_using', label: 'Already using similar' },
              { id: 'unsuitable', label: 'Avoid active' },
            ].map((fb) => (
              <TouchableOpacity
                key={fb.id}
                style={[styles.feedbackPill, { borderColor: theme.colors.border }]}
                onPress={async () => {
                  try {
                    await api.submitRecommendationFeedback(product.id, fb.id);
                    alert(`Thank you! Mosi recorded "${fb.label}" to refine future suggestions.`);
                  } catch {}
                }}
              >
                <AppText variant="caption" tone="secondary">
                  {fb.label}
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
    paddingHorizontal: Spacing.lg,
    paddingTop: Spacing.md,
    paddingBottom: Spacing.xs,
  },
  navBtn: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  navTitle: {
    flex: 1,
    textAlign: 'center',
    paddingHorizontal: Spacing.sm,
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
  cardHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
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
  feedbackPill: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: Radii.pill,
    borderWidth: 1,
  },
  ingHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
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
