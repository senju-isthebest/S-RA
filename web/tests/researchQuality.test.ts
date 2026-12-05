import { describe, expect, it } from 'vitest';
import { detectEvidenceConflicts } from '../src/engine/evidenceConflicts';
import { auditResearchCitations } from '../src/engine/researchEngine';
import type { ClaimSupport } from '../src/engine/researchEngine';
import {
  citationEvalCases,
  conflictEvalCases,
  toEvidence
} from './fixtures/researchQualitySet';

/**
 * Precision/recall harness for the offline research triage engines.
 *
 * The labels are author-authored fixtures, so this measures regressions against
 * an explicit contract and surfaces known weaknesses (for example paraphrases).
 * It is not a substitute for an independently labeled expert corpus.
 */

const SUPPORT_RANK: ClaimSupport[] = ['SUPPORTED', 'WEAK_SUPPORT', 'UNKNOWN_CITATION', 'UNCITED'];

describe('offline research quality evaluation', () => {
  it('reports citation support precision and recall against the labeled set', () => {
    let truePositive = 0;
    let falsePositive = 0;
    let falseNegative = 0;
    let trueUnsupported = 0;
    let flaggedUnsupported = 0;
    const misses: string[] = [];
    let reviewedCases = 0;

    for (const testCase of citationEvalCases) {
      const audit = auditResearchCitations(testCase.answer, toEvidence(testCase.sources));

      if (testCase.expected === null) {
        expect(audit.claimAudits, testCase.id).toHaveLength(0);
        continue;
      }

      reviewedCases++;
      expect(audit.claimAudits, testCase.id).toHaveLength(1);
      const actual = audit.claimAudits[0].support;
      const expectedSupported = testCase.expected === 'SUPPORTED';
      const actualSupported = actual === 'SUPPORTED';

      if (expectedSupported) {
        if (actualSupported) truePositive++;
        else {
          falseNegative++;
          misses.push(`${testCase.id}: expected SUPPORTED, got ${actual} (${testCase.note})`);
        }
      } else {
        trueUnsupported++;
        if (!actualSupported) flaggedUnsupported++;
        else {
          falsePositive++;
          misses.push(`${testCase.id}: expected ${testCase.expected}, got SUPPORTED (${testCase.note})`);
        }
      }

      // A label can only ever map to one of the documented categories.
      expect(SUPPORT_RANK, testCase.id).toContain(actual);
    }

    const supportedPrecision = truePositive / Math.max(1, truePositive + falsePositive);
    const supportedRecall = truePositive / Math.max(1, truePositive + falseNegative);
    const riskRecall = flaggedUnsupported / Math.max(1, trueUnsupported);

    // eslint-disable-next-line no-console
    console.log(
      `[citation-eval] cases=${reviewedCases} supportedPrecision=${supportedPrecision.toFixed(2)} ` +
      `supportedRecall=${supportedRecall.toFixed(2)} riskRecall=${riskRecall.toFixed(2)} ` +
      `misses=${misses.length ? misses.join(' | ') : 'none'}`
    );

    // Trust-critical: the audit must not call an unsupported claim supported.
    expect(supportedPrecision).toBeGreaterThanOrEqual(0.9);
    expect(riskRecall).toBeGreaterThanOrEqual(0.9);
    // Lexical triage is expected to miss some genuine paraphrases.
    expect(supportedRecall).toBeGreaterThanOrEqual(0.8);
  });

  it('reports conflict precision, recall, and signal accuracy against the labeled set', () => {
    let truePositive = 0;
    let falsePositive = 0;
    let falseNegative = 0;
    let signalMatches = 0;
    const misses: string[] = [];

    for (const testCase of conflictEvalCases) {
      const conflicts = detectEvidenceConflicts(toEvidence(testCase.sources));
      const detected = conflicts.length > 0;
      const expectedConflict = testCase.expected !== 'NONE';

      if (expectedConflict && detected) {
        truePositive++;
        if (conflicts[0].signal === testCase.expected) signalMatches++;
        else {
          misses.push(`${testCase.id}: expected ${testCase.expected}, got ${conflicts[0].signal}`);
        }
      } else if (expectedConflict) {
        falseNegative++;
        misses.push(`${testCase.id}: missed ${testCase.expected} (${testCase.note})`);
      } else if (detected) {
        falsePositive++;
        misses.push(`${testCase.id}: false ${conflicts[0].signal} (${testCase.note})`);
      }
    }

    const precision = truePositive / Math.max(1, truePositive + falsePositive);
    const recall = truePositive / Math.max(1, truePositive + falseNegative);
    const signalAccuracy = signalMatches / Math.max(1, truePositive);

    // eslint-disable-next-line no-console
    console.log(
      `[conflict-eval] cases=${conflictEvalCases.length} precision=${precision.toFixed(2)} ` +
      `recall=${recall.toFixed(2)} signalAccuracy=${signalAccuracy.toFixed(2)} ` +
      `misses=${misses.length ? misses.join(' | ') : 'none'}`
    );

    expect(falsePositive).toBe(0);
    expect(precision).toBe(1);
    expect(recall).toBeGreaterThanOrEqual(0.9);
    expect(signalAccuracy).toBeGreaterThanOrEqual(0.9);
  });
});
