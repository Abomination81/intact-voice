// Project guidance adapted from the Slopless checker. These are
// editorial choices, not verified predictors of a commercial detector score.
export const sourceModes = {
  'author-draft': 'Make the smallest edits needed for the brief. Keep the author’s sentences and quirks, including fragments and emphasis. Suggest major structural changes in editorialNotes; do not broadly rewrite for polish. List any spelling fixes in editorialNotes.',
  notes: 'Arrange the supplied notes around the reader’s task. Keep usable original sentences. Add only the connective wording needed to join them, without turning guesses into facts.',
  brief: 'Choose an angle supported by the supplied facts and purpose. Develop only supplied material and brief.evidence. Record gaps in missingEvidence; do not fill them with plausible personal experience or invented numbers.',
  'ai-draft': 'Reconsider the organization using the supported material. Avoid merely swapping synonyms. Preserve every material condition and qualification while choosing a useful progression.'
};

export const platformGuidance = {
  x: 'Use plain text for an X long post. Use clear plain labels when needed. Open with a useful supplied detail. Avoid decorative formatting and generic engagement prompts.',
  thread: 'Use plain text, with posts separated by a line containing only ---. Keep each post self-contained and avoid splitting a sentence between posts. Prefer concise posts; final platform length limits still need checking.',
  linkedin: 'Lead with a concrete, supported observation. Group related sentences into paragraphs. Avoid decorative emoji bullets, markdown bold, generic hooks, and a forced engagement question.',
  blog: 'Use useful sentence-case headings and retain relevant source links. Let the depth determine the length. Avoid redundant roadmaps and recaps; keep an explanation or conclusion when it serves this reader.',
  email: 'Write a plain email: a direct first line that says why you are writing, short paragraphs, one clear ask or next step, a short sign-off. No headings, no marketing hooks, no bold.',
  generic: 'Plain prose in short paragraphs. Keep useful headings from the source. No decorative formatting.'
};

export function editorialOptions(brief = {}) {
  const medium = (brief.medium ?? '').toLowerCase();
  const platform = brief.platform ?? (medium.includes('linkedin') ? 'linkedin' : medium.includes('thread') ? 'thread' : /\bx\b|twitter/.test(medium) ? 'x' : medium.includes('email') ? 'email' : 'generic');
  return { platform, sourceMode: brief.sourceMode ?? 'ai-draft' };
}

export function editorialGuidance(brief) {
  const { platform, sourceMode } = editorialOptions(brief);
  return `Source mode: ${sourceMode}. ${sourceModes[sourceMode]}\nPlatform: ${platform}. ${platformGuidance[platform]}\nUse only the voice supplied for this author. Do not assume a personal narrator.\nLocal checker findings are tentative editorial observations, never evidence of authorship. Keep necessary negation, uncertainty, attribution, technical terms and quoted wording even when flagged. Do not add numbers, links, first person, or varied sentence lengths merely to clear findings. Put missing facts in missingEvidence, not publication text. In editorialNotes, identify concrete changes and any substantial flagged wording retained on purpose. Source-mode limits and factual fidelity take precedence over an experiment recipe.`;
}
