import { validateText, validateBrief } from './editor.mjs';
import { sourceUnits, validateLedger, protectFacts, restoreFacts, exactFactIssues, factReviewIssues, FACT_POLICY } from './fact-preservation.mjs';
import { fingerprint } from './providers.mjs';

// This is an internal service, not an HTTP handler. Publish only publicRewriteResult;
// the audit deliberately preserves failed drafts for the private experiment journal.
export async function strictRewrite({ original, brief = {}, writer, recipe, feedback = null, candidateChecks = () => [], onStage = async () => {} }) {
  validateText(original); validateBrief(brief);
  if (original.includes('[[NW_LOCK_')) throw new Error('Source contains reserved protection syntax.');
  if ((brief.mustKeep ?? []).some(s => !original.includes(s))) throw new Error('Protected customer text is absent from original.');
  const units = sourceUnits(original);
  if (units.length > 500) throw new Error('Strict mode supports at most 500 source units per request.');
  const audit = { policy: FACT_POLICY, sourceHash: fingerprint(original), extractions: [], revisions: [] };
  let ledger, extractionFeedback = null;
  for (let extraction = 0; extraction < 2; extraction++) {
    ledger = await writer.extractFacts(original, units, extractionFeedback);
    const entry = { ledger, issues: [] }; audit.extractions.push(entry); audit.ledger = ledger;
    try { validateLedger(original, units, ledger); } catch (e) { entry.issues.push(e.message); }
    await onStage(audit);
    if (!entry.issues.length) break;
    if (extraction === 1) throw new Error('Fact extraction failed after one correction: ' + entry.issues.join('; '));
    extractionFeedback = { previousLedger: ledger, issues: entry.issues,
      instruction: 'Correct only these structural or source-anchoring errors. Evidence must be a verbatim contiguous source substring, never an ellipsis or paraphrase. Return the complete corrected ledger.' };
  }
  let protection = protectFacts(original, brief, ledger, units);
  audit.protection = protection;
  audit.protectionHistory = [protection];
  await onStage(audit);
  let previous = null;
  for (let revision = 0; revision < 2; revision++) {
    const draft = await writer.rewriteProtected(original, brief, { ...feedback,
      factRepair: previous ? { encodedDraft: previous.encoded, restoredDraft: previous.content, issues: previous.issues } : null }, recipe, protection);
    if (typeof draft?.content !== 'string' || !Array.isArray(draft.editorialNotes) || !Array.isArray(draft.missingEvidence) ||
        [...draft.editorialNotes, ...draft.missingEvidence].some(x => typeof x !== 'string')) throw new Error('Malformed protected draft.');
    const attempt = { revision, encoded: draft.content, protectionHash: fingerprint(JSON.stringify(protection)),
      editorialNotes: draft.editorialNotes, missingEvidence: draft.missingEvidence, issues: [] };
    audit.revisions.push(attempt);
    try { attempt.content = restoreFacts(draft.content, protection); validateText(attempt.content); }
    catch (e) { attempt.issues.push(e.message); }
    if (attempt.content) {
      attempt.hash = fingerprint(attempt.content);
      attempt.issues.push(...exactFactIssues(original, attempt.content, protection), ...candidateChecks(original, attempt.content, brief));
    }
    if (!Array.isArray(draft.missingEvidence) || draft.missingEvidence.length) attempt.issues.push('Unresolved missing evidence.');
    await onStage(audit);
    if (!attempt.issues.length) {
      attempt.review = await writer.reviewFacts(original, attempt.content, brief, protection);
      attempt.reviews = [attempt.review];
      // A writer cannot repair an extraction error. Give it back to the
      // extractor within the same two-extraction cap, then recheck the SAME text.
      if (Array.isArray(attempt.review?.ledgerIssues) && attempt.review.ledgerIssues.length && audit.extractions.length < 2) {
        const corrected = await writer.extractFacts(original, units, { previousLedger: ledger, issues: attempt.review.ledgerIssues,
          instruction: 'Correct these source-ledger errors only; preserve all original facts and exact evidence. Return the full ledger. Do not change the article.' });
        const entry = { ledger: corrected, reason: 'semantic-ledger-correction', issues: [] };
        audit.extractions.push(entry);
        try { validateLedger(original, units, corrected); } catch (e) { entry.issues.push(e.message); }
        if (!entry.issues.length) {
          ledger = corrected; protection = protectFacts(original, brief, ledger, units);
          audit.ledger = ledger; audit.protection = protection; audit.protectionHistory.push(protection);
          attempt.issues.push(...exactFactIssues(original, attempt.content, protection));
          if (!attempt.issues.length) {
            attempt.review = await writer.reviewFacts(original, attempt.content, brief, protection);
            attempt.reviews.push(attempt.review);
          }
        } else attempt.issues.push(...entry.issues);
        await onStage(audit);
      }
      attempt.issues.push(...factReviewIssues(attempt.review, protection));
      attempt.validationProtectionHash = fingerprint(JSON.stringify(protection));
      await onStage(audit);
    }
    if (!attempt.issues.length) {
      return { status: attempt.content === original ? 'unchanged' : 'rewritten', content: attempt.content,
        review: { faithful: true, issues: [], reviewer: 'gpt-6-luna with complete source/claim coverage' }, audit,
        editorialNotes: draft.editorialNotes, missingEvidence: [] };
    }
    if (attempt.review?.ledgerIssues?.length) {
      return { status: 'fact_preservation_failed', content: null, review: { faithful: false, issues: attempt.issues }, audit };
    }
    // A corrected ledger may have a new token map. Preserve the old encoded
    // draft in the audit, but never send stale tokens to a repair request.
    if (attempt.protectionHash !== fingerprint(JSON.stringify(protection))) {
      previous = { ...attempt, encoded: null };
      continue;
    }
    previous = attempt;
  }
  return { status: 'fact_preservation_failed', content: null, review: { faithful: false, issues: previous.issues }, audit };
}

export function publicRewriteResult(result) {
  const last = result.audit?.revisions?.at(-1), protection = result.audit?.protection;
  const accepted = Boolean(['rewritten', 'unchanged'].includes(result.status) && result.review?.faithful === true && !result.review.issues?.length &&
    result.audit?.policy === FACT_POLICY && protection && last && Array.isArray(last.issues) && last.issues.length === 0 && typeof result.content === 'string' &&
    last.hash === fingerprint(result.content) && factReviewIssues(last.review, protection).length === 0);
  return { status: accepted ? result.status : 'fact_preservation_failed', content: accepted ? result.content : null,
    fidelity: { policy: FACT_POLICY, passed: accepted, repairs: Math.max(0, (result.audit?.revisions?.length ?? 1) - 1) } };
}
