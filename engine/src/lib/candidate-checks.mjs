import { validateText, protectedTextIssues, wordCount } from './editor.mjs';

// Shared by the experiment runner and the reusable service.
export function candidateIssues(original, candidate, brief) {
  const issues = protectedTextIssues(candidate, brief);
  validateText(candidate);
  const ratio = wordCount(candidate) / wordCount(original);
  if (!['notes', 'brief'].includes(brief.sourceMode) && (ratio < .65 || ratio > 1.5)) issues.push('Length changed outside 65–150% of the source; review scope.');
  if (/[\u200b-\u200f\u202a-\u202e\u2060-\u206f\ufeff]/u.test(candidate)) issues.push('Invisible or directional control characters are not allowed in this experiment.');
  if (/\[NEED\b[^\]]*\]/iu.test(candidate)) issues.push('Unresolved [NEED] placeholder; supply the missing fact before scoring publication copy.');
  return issues;
}
