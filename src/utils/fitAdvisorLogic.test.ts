import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildFitAdvisorPrompt,
  classifyGeminiApiError,
  extractFitAdvisorJsonText,
  FIT_ADVISOR_JSON_SCHEMA,
  normalizeFitAdvisorReport,
  parseFitAdvisorJsonOutput,
  validateFitAdvisorRequest,
} from './fitAdvisorLogic';

test('validateFitAdvisorRequest rejects missing photos or out-of-range measurements', () => {
  const missingPerson = validateFitAdvisorRequest({
    personImage: '',
    garmentImage: '/src/assets/images/garment.jpg',
  });
  assert.equal(missingPerson.valid, false);
  assert.ok(missingPerson.errorEn);

  const badHeight = validateFitAdvisorRequest({
    personImage: '/src/assets/images/person.jpg',
    garmentImage: '/src/assets/images/garment.jpg',
    heightCm: 50,
  });
  assert.equal(badHeight.valid, false);

  const badWeight = validateFitAdvisorRequest({
    personImage: '/src/assets/images/person.jpg',
    garmentImage: '/src/assets/images/garment.jpg',
    heightCm: 170,
    weightKg: 400,
  });
  assert.equal(badWeight.valid, false);

  const valid = validateFitAdvisorRequest({
    personImage: '/src/assets/images/person.jpg',
    garmentImage: '/src/assets/images/garment.jpg',
    heightCm: 172,
    weightKg: 65,
    fitPreference: 'regular',
  });
  assert.equal(valid.valid, true);
});

test('buildFitAdvisorPrompt embeds garment context, measurements, preference, and target language', () => {
  const promptEn = buildFitAdvisorPrompt({
    garmentLabel: 'Denim Jacket',
    garmentDescription: 'Indigo selvedge denim trucker jacket',
    garmentType: 'upper_body',
    fitPreference: 'relaxed',
    heightCm: 176,
    weightKg: 70,
    language: 'en',
  });
  assert.ok(promptEn.includes('Denim Jacket'));
  assert.ok(promptEn.includes('176 cm'));
  assert.ok(promptEn.includes('70 kg'));
  assert.ok(promptEn.includes('Relaxed'));
  assert.ok(promptEn.includes('English'));

  const promptHi = buildFitAdvisorPrompt({
    garmentLabel: 'लिनन शर्ट',
    garmentDescription: 'Sand linen shirt',
    garmentType: 'upper_body',
    fitPreference: 'slim',
    language: 'hi',
  });
  assert.ok(promptHi.includes('Hindi'));
  assert.ok(promptHi.includes('Slim'));
});

test('normalizeFitAdvisorReport sanitizes partial/invalid enum outputs safely', () => {
  const normalized = normalizeFitAdvisorReport(
    {
      recommendedSize: 'L',
      alternativeSize: 'M for closer waist line',
      confidence: 'HIGH',
      summaryVerdict: 'Good shoulder balance with room for knitwear.',
      bodyProportions: {
        buildType: 'Athletic Medium',
        shoulderHipBalance: 'Broader Shoulders',
        torsoLegRatio: 'Balanced 1:1.1',
        proportionNotes: 'Well-defined shoulder seam alignment.',
      },
      garmentAnalysis: {
        cutProfile: 'Boxy Denim Cut',
        stretchAllowance: 'Minimal stretch',
      },
      zoneBreakdown: [
        {
          zone: 'Shoulders',
          rating: 'IDEAL',
          ratingLabel: 'Ideal Seam',
          note: 'Aligns cleanly at shoulder bone.',
        },
        {
          zone: 'Sleeves',
          rating: 'unknown_rating',
          ratingLabel: 'Full Length',
          note: 'Hits comfortably at wrist.',
        },
      ],
      estimatedMeasurements: {
        shoulderCm: '45 cm',
        chestCm: '98 cm',
        waistCm: '82 cm',
        lengthCm: '66 cm',
      },
      tailoringTips: ['Leave top cuff unbuttoned for mobility.', 'Pair with mid-rise denim.'],
    },
    'en',
  );

  assert.equal(normalized.recommendedSize, 'L');
  assert.equal(normalized.confidence, 'high');
  assert.equal(normalized.zoneBreakdown.length, 2);
  assert.equal(normalized.zoneBreakdown[0].rating, 'ideal');
  assert.equal(normalized.zoneBreakdown[1].rating, 'ideal');
  assert.equal(normalized.estimatedMeasurements.shoulderCm, '45 cm');
  assert.equal(normalized.tailoringTips.length, 2);
});

test('FIT_ADVISOR_JSON_SCHEMA uses standard lowercase JSON Schema types', () => {
  assert.equal(FIT_ADVISOR_JSON_SCHEMA.type, 'object');
  assert.equal(FIT_ADVISOR_JSON_SCHEMA.properties.zoneBreakdown.type, 'array');
  assert.equal(FIT_ADVISOR_JSON_SCHEMA.properties.recommendedSize.type, 'string');
});

test('extractFitAdvisorJsonText falls back to steps and parseFitAdvisorJsonOutput strips code fences', () => {
  const fromSteps = extractFitAdvisorJsonText({
    steps: [{ type: 'model_output', content: [{ type: 'text', text: '```json\n{"recommendedSize":"M"}\n```' }] }],
  });
  assert.deepEqual(parseFitAdvisorJsonOutput(fromSteps), { recommendedSize: 'M' });
});

test('classifyGeminiApiError maps key errors and SDK rate limit errors cleanly', () => {
  const keyErr = classifyGeminiApiError(new Error('403 PERMISSION_DENIED: API_KEY_INVALID'));
  assert.equal(keyErr.status, 403);
  assert.equal(keyErr.code, 'GEMINI_KEY_INVALID');

  const quotaErr = classifyGeminiApiError(new Error('429 RESOURCE_EXHAUSTED'));
  assert.equal(quotaErr.status, 429);
  assert.equal(quotaErr.code, 'GEMINI_QUOTA_EXCEEDED');

  const sdkRateErr = classifyGeminiApiError({
    message: 'Request failed',
    cause: {
      statusCode: 429,
      body: '{"error":{"message":"Rate limit exceeded for model","code":"too_many_requests"}}',
    },
  });
  assert.equal(sdkRateErr.status, 429);
  assert.equal(sdkRateErr.code, 'GEMINI_QUOTA_EXCEEDED');
});
