import type {
  ScannerCategory,
  ScannerCompatibilityStatus,
  ScannerPanelType,
} from '../../types/api';

export type ScannerFlowStep = 'capture' | 'review' | 'category' | 'analysing' | 'report';

export interface CapturedPanel {
  id: string;
  panel_type: ScannerPanelType;
  uri?: string;
  base64?: string;
  manual_panel_text?: string;
}

export const PANEL_OPTIONS: { id: ScannerPanelType; label: string }[] = [
  { id: 'front', label: 'Front Label' },
  { id: 'ingredients', label: 'Ingredients List' },
  { id: 'nutrition', label: 'Nutrition Facts' },
  { id: 'other', label: 'Usage / Other' },
];

export const SCANNER_CATEGORIES: { id: ScannerCategory; label: string }[] = [
  { id: 'skincare', label: 'Skincare' },
  { id: 'haircare', label: 'Haircare' },
  { id: 'nutrition', label: 'Nutrition' },
  { id: 'unknown', label: 'Unknown / Other' },
];

export const SUBCATEGORIES_BY_CATEGORY: Record<ScannerCategory, string[]> = {
  skincare: ['Cleanser', 'Serum', 'Moisturiser', 'Sunscreen', 'Body wash', 'Treatment'],
  haircare: ['Shampoo', 'Conditioner', 'Hair oil', 'Hair serum', 'Scalp treatment'],
  nutrition: [
    'Multivitamin',
    'Mineral supplement',
    'Protein product',
    'Nutritional powder',
    "Children's nutrition",
    'Other packaged nutrition product',
  ],
  unknown: ['General personal care', 'Unsupported / unclear'],
};

export function addOrReplacePanel(
  panels: CapturedPanel[],
  nextPanel: CapturedPanel
): CapturedPanel[] {
  const existingIdx = panels.findIndex((p) => p.id === nextPanel.id);
  if (existingIdx !== -1) {
    const updated = [...panels];
    updated[existingIdx] = nextPanel;
    return updated;
  }
  return [...panels, nextPanel];
}

export function removePanel(panels: CapturedPanel[], id: string): CapturedPanel[] {
  return panels.filter((p) => p.id !== id);
}

export function canStartExtraction(panels: CapturedPanel[], manualText: string): boolean {
  return panels.length > 0 || manualText.trim().length >= 3;
}

export function getCompatibilityBadgeMeta(status: ScannerCompatibilityStatus): {
  label: string;
  tone: 'positive' | 'caution' | 'danger' | 'neutral';
} {
  switch (status) {
    case 'good_match':
      return { label: 'Good match', tone: 'positive' };
    case 'potential_match':
      return { label: 'Potential match', tone: 'positive' };
    case 'limited_information':
      return { label: 'Limited information', tone: 'caution' };
    case 'not_recommended':
      return { label: 'Not recommended based on restrictions', tone: 'danger' };
    case 'unable_to_assess':
    default:
      return { label: 'Unable to assess', tone: 'neutral' };
  }
}
