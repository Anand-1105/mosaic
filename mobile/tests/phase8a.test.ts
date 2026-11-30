import assert from 'node:assert/strict';
import test from 'node:test';

import {
  addOrReplacePanel,
  canStartExtraction,
  getCompatibilityBadgeMeta,
  removePanel,
  SUBCATEGORIES_BY_CATEGORY,
  type CapturedPanel,
} from '../src/features/scanner/scannerFlow.ts';

test('multi-image panel add, replace, and remove preserves order and replaces cleanly', () => {
  const initial: CapturedPanel[] = [];
  const p1: CapturedPanel = { id: 'front-1', panel_type: 'front', uri: 'file:///front.jpg' };
  const p2: CapturedPanel = { id: 'ing-1', panel_type: 'ingredients', uri: 'file:///ing.jpg' };

  let panels = addOrReplacePanel(initial, p1);
  panels = addOrReplacePanel(panels, p2);
  assert.equal(panels.length, 2);

  // Replace front panel
  const p1Replaced: CapturedPanel = { id: 'front-1', panel_type: 'front', uri: 'file:///front_retake.jpg' };
  panels = addOrReplacePanel(panels, p1Replaced);
  assert.equal(panels.length, 2);
  assert.equal(panels[0].uri, 'file:///front_retake.jpg');

  // Remove ingredients panel
  panels = removePanel(panels, 'ing-1');
  assert.equal(panels.length, 1);
  assert.equal(panels[0].id, 'front-1');
});

test('canStartExtraction validates images or sufficient manual text', () => {
  assert.equal(canStartExtraction([], ''), false);
  assert.equal(canStartExtraction([], 'hi'), false);
  assert.equal(canStartExtraction([], 'Niacinamide 10%'), true);
  assert.equal(canStartExtraction([{ id: 'p1', panel_type: 'front', uri: 'file:///a.jpg' }], ''), true);
});

test('scanner subcategories include Skincare, Haircare, Nutrition, and Kids Nutrition', () => {
  assert.ok(SUBCATEGORIES_BY_CATEGORY.skincare.includes('Serum'));
  assert.ok(SUBCATEGORIES_BY_CATEGORY.haircare.includes('Scalp treatment'));
  assert.ok(SUBCATEGORIES_BY_CATEGORY.nutrition.includes("Children's nutrition"));
});

test('compatibility badge metadata maps every Phase 8A status cleanly', () => {
  assert.equal(getCompatibilityBadgeMeta('good_match').tone, 'positive');
  assert.equal(getCompatibilityBadgeMeta('potential_match').label, 'Potential match');
  assert.equal(getCompatibilityBadgeMeta('limited_information').tone, 'caution');
  assert.equal(getCompatibilityBadgeMeta('not_recommended').tone, 'danger');
  assert.equal(getCompatibilityBadgeMeta('unable_to_assess').tone, 'neutral');
});
