import { Ionicons } from '@expo/vector-icons';
import React, { useState } from 'react';
import { Linking, Pressable, StyleSheet, View } from 'react-native';

import { AppText, Card } from '../ui';
import { Radii, Spacing, useTheme } from '../../theme';

export interface IngredientIntelligenceProps {
  name: string;
  declared_concentration?: string | null;
  is_key_active?: boolean;
  is_verified_fact?: boolean; // true = Verified Mosaic catalogue, false = OCR/AI extracted
  what_is_it?: string | null;
  what_does_it_do?: string | null;
  why_it_matters_to_user?: string | null;
  precautions?: string | null;
  evidence_level?: 'well_established' | 'limited_or_emerging' | 'unavailable';
  evidence_provenance?: string | null;
  evidence_url?: string | null;
  inci_name?: string | null;
  defaultExpanded?: boolean;
}

export function ExpandableIngredientCard({
  name,
  declared_concentration,
  is_key_active,
  is_verified_fact = false,
  what_is_it,
  what_does_it_do,
  why_it_matters_to_user,
  precautions,
  evidence_level = 'unavailable',
  evidence_provenance,
  evidence_url,
  inci_name,
  defaultExpanded = false,
}: IngredientIntelligenceProps) {
  const { theme } = useTheme();
  const [expanded, setExpanded] = useState(defaultExpanded);

  const evidenceLabel =
    evidence_level === 'well_established'
      ? 'Well-Established Clinical Evidence'
      : evidence_level === 'limited_or_emerging'
        ? 'Emerging / Preliminary Evidence'
        : 'Evidence Status: Unpublished / Emerging';

  return (
    <Card
      elevated
      style={[
        styles.card,
        {
          borderColor: is_key_active ? theme.colors.accent : theme.colors.border,
          backgroundColor: theme.colors.surface,
        },
      ]}
    >
      <Pressable
        onPress={() => setExpanded((prev) => !prev)}
        accessibilityRole="button"
        accessibilityLabel={`${name} ingredient details, ${expanded ? 'collapse' : 'expand'}`}
        style={styles.headerPressable}
      >
        <View style={styles.titleRow}>
          <View style={styles.nameGroup}>
            <AppText variant="body" style={{ fontWeight: '700', fontSize: 16 }}>
              {name}
            </AppText>
            {declared_concentration ? (
              <View style={[styles.concentrationBadge, { backgroundColor: theme.colors.accentSoft }]}>
                <AppText variant="micro" tone="primary" style={{ fontWeight: '700' }}>
                  {declared_concentration}
                </AppText>
              </View>
            ) : null}
            {is_key_active ? (
              <View style={[styles.activePill, { backgroundColor: theme.colors.accentSoft }]}>
                <AppText variant="micro" tone="primary" style={{ fontWeight: '600' }}>
                  ACTIVE
                </AppText>
              </View>
            ) : null}
          </View>

          <View style={styles.provenancePillRow}>
            <View
              style={[
                styles.provenancePill,
                {
                  backgroundColor: is_verified_fact ? theme.colors.surfaceMuted : '#FFFBEB',
                  borderColor: is_verified_fact ? theme.colors.border : '#D97706',
                },
              ]}
            >
              <Ionicons
                name={is_verified_fact ? 'shield-checkmark' : 'scan-outline'}
                size={11}
                color={is_verified_fact ? theme.colors.accent : '#D97706'}
              />
              <AppText
                variant="micro"
                style={{
                  fontSize: 10,
                  fontWeight: '600',
                  color: is_verified_fact ? theme.colors.textSecondary : '#92400E',
                }}
              >
                {is_verified_fact ? 'Verified Fact' : 'Extracted Claim'}
              </AppText>
            </View>
            <Ionicons
              name={expanded ? 'chevron-up' : 'chevron-down'}
              size={18}
              color={theme.colors.textMuted}
            />
          </View>
        </View>

        {/* Short Summary line when collapsed */}
        {!expanded && (what_does_it_do || what_is_it) ? (
          <AppText variant="caption" tone="secondary" numberOfLines={1} style={{ marginTop: 2 }}>
            {what_does_it_do || what_is_it}
          </AppText>
        ) : null}
      </Pressable>

      {/* Expanded Details */}
      {expanded ? (
        <View style={styles.expandedContent}>
          {what_is_it ? (
            <View style={styles.block}>
              <AppText variant="micro" tone="muted" style={styles.blockHeader}>
                WHAT IS IT?
              </AppText>
              <AppText variant="caption" tone="secondary">
                {what_is_it}
              </AppText>
            </View>
          ) : null}

          {what_does_it_do ? (
            <View style={styles.block}>
              <AppText variant="micro" tone="muted" style={styles.blockHeader}>
                WHAT DOES IT DO?
              </AppText>
              <AppText variant="caption" tone="secondary">
                {what_does_it_do}
              </AppText>
            </View>
          ) : null}

          {why_it_matters_to_user ? (
            <View
              style={[
                styles.block,
                styles.matterBox,
                { backgroundColor: theme.colors.surfaceElevated, borderColor: theme.colors.accentSoft },
              ]}
            >
              <AppText variant="micro" tone="accent" style={styles.blockHeader}>
                WHY IT MATTERS FOR YOU
              </AppText>
              <AppText variant="caption" tone="primary" style={{ fontWeight: '500' }}>
                {why_it_matters_to_user}
              </AppText>
            </View>
          ) : null}

          {precautions ? (
            <View style={[styles.precautionRow, { backgroundColor: '#FFFBEB', borderColor: '#FDE68A' }]}>
              <Ionicons name="alert-circle-outline" size={15} color="#D97706" />
              <AppText variant="micro" style={{ color: '#92400E', flex: 1 }}>
                {precautions}
              </AppText>
            </View>
          ) : null}

          {/* Evidence Provenance Footer */}
          <View style={[styles.evidenceFooter, { borderTopColor: theme.colors.borderSubtle }]}>
            <View style={styles.evidenceLeft}>
              <Ionicons
                name={evidence_level === 'well_established' ? 'checkmark-circle-outline' : 'document-text-outline'}
                size={14}
                color={theme.colors.textMuted}
              />
              <AppText variant="micro" tone="muted" style={{ flexShrink: 1 }}>
                {evidenceLabel} · {evidence_provenance || 'Monograph Reference'}
              </AppText>
            </View>

            {evidence_url ? (
              <Pressable
                onPress={() => void Linking.openURL(evidence_url)}
                accessibilityRole="link"
                accessibilityLabel="Open external evidence study"
                style={styles.evidenceLink}
              >
                <AppText variant="micro" tone="accent" style={{ fontWeight: '600' }}>
                  PubMed / Source
                </AppText>
                <Ionicons name="open-outline" size={12} color={theme.colors.accent} />
              </Pressable>
            ) : null}
          </View>

          {inci_name ? (
            <AppText variant="micro" tone="muted" style={{ fontStyle: 'italic', marginTop: 2 }}>
              INCI: {inci_name}
            </AppText>
          ) : null}
        </View>
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  card: {
    padding: Spacing.sm,
    borderRadius: Radii.md,
    borderWidth: 1,
    gap: Spacing.xxs,
  },
  headerPressable: {
    gap: 2,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.xs,
  },
  nameGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexWrap: 'wrap',
    flex: 1,
  },
  concentrationBadge: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: Radii.pill,
  },
  activePill: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: Radii.pill,
  },
  provenancePillRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  provenancePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: Radii.pill,
    borderWidth: 1,
  },
  expandedContent: {
    gap: Spacing.xs,
    marginTop: Spacing.xs,
    paddingTop: Spacing.xs,
  },
  block: {
    gap: 2,
  },
  blockHeader: {
    fontWeight: '700',
    fontSize: 10,
    letterSpacing: 0.5,
  },
  matterBox: {
    padding: Spacing.xs,
    borderRadius: Radii.sm,
    borderWidth: 1,
  },
  precautionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    padding: Spacing.xs,
    borderRadius: Radii.sm,
    borderWidth: 1,
  },
  evidenceFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: Spacing.xs,
    borderTopWidth: 1,
    gap: Spacing.xs,
    flexWrap: 'wrap',
  },
  evidenceLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    flex: 1,
  },
  evidenceLink: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
});
