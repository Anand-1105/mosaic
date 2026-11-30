import assert from 'node:assert/strict';
import test from 'node:test';
import fs from 'node:fs';
import path from 'node:path';

import { API_CONFIG } from '../src/services/apiConfig.ts';

test('mobile API_CONFIG never references private backend secrets', () => {
  const apiConfigSrc = fs.readFileSync(
    path.resolve(import.meta.dirname, '../src/services/apiConfig.ts'),
    'utf8'
  );
  assert.equal(apiConfigSrc.includes('SERVICE_ROLE'), false);
  assert.equal(apiConfigSrc.includes('JWT_SECRET'), false);
  assert.equal(apiConfigSrc.includes('GROQ_API_KEY'), false);
  assert.equal(apiConfigSrc.includes('CLOUDINARY_API_SECRET'), false);
  assert.ok(typeof API_CONFIG.baseUrl === 'string');
});

test('mobile environment files do not leak private backend keys', () => {
  const mobileRoot = path.resolve(import.meta.dirname, '..');
  for (const envFile of ['.env', '.env.local', '.env.example']) {
    const fullPath = path.join(mobileRoot, envFile);
    if (fs.existsSync(fullPath)) {
      const nonCommentLines = fs
        .readFileSync(fullPath, 'utf8')
        .split(/\r?\n/)
        .filter((line) => line.trim() && !line.trim().startsWith('#'))
        .join('\n');
      assert.equal(nonCommentLines.includes('gsk_'), false, `${envFile} must never contain Groq keys`);
      assert.equal(nonCommentLines.includes('sb_secret_'), false, `${envFile} must never contain Supabase secret role keys`);
      assert.equal(nonCommentLines.includes('CLOUDINARY_API_SECRET'), false, `${envFile} must never contain Cloudinary secrets`);
      assert.equal(nonCommentLines.includes('SUPABASE_SERVICE_ROLE_KEY'), false, `${envFile} must never contain service role key`);
    }
  }
});

test('eas.json contains valid development, preview, and production profiles', () => {
  const easPath = path.resolve(import.meta.dirname, '../eas.json');
  assert.equal(fs.existsSync(easPath), true);
  const eas = JSON.parse(fs.readFileSync(easPath, 'utf8'));
  assert.ok(eas.build?.development);
  assert.ok(eas.build?.preview);
  assert.ok(eas.build?.production);
  assert.equal(eas.build.production.android.buildType, 'app-bundle');
});
