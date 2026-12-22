// The admin stores achievements as a title and a sentence. These read the
// placing out of the text, so the results board and the timeline can show it.

const PLACES = { '1st': '1st', first: '1st', '2nd': '2nd', second: '2nd', '3rd': '3rd', third: '3rd' };

/**
 * "2nd place", "Champions", "1st in Innovation"… or null when the text doesn't
 * name a podium finish or an award. A result typed in the admin comes first.
 */
export function getResult({ title = '', description = '', result = '' }) {
  if (result.trim()) return result.trim();
  const text = `${title}. ${description}`;

  if (/\bchampionship title\b|\bcrowned champions?\b/i.test(text)) return 'Champions';

  const category = text.match(/\b(1st|2nd|3rd|first|second|third) place in the ([A-Z][\w-]*)(?: Race)? (?:category|class)/i);
  if (category) return `${PLACES[category[1].toLowerCase()]} in ${category[2]}`;

  const runnerUp = text.match(/\b(1st|2nd|first|second) runner[- ]up\b/i);
  if (runnerUp) return `${PLACES[runnerUp[1].toLowerCase()]} runner-up`;

  const place = text.match(/\b(1st|2nd|3rd|first|second|third) (?:place|position)\b|\b(?:finished|placed|ranked) (1st|2nd|3rd|first|second|third)\b/i);
  if (place) return `${PLACES[(place[1] || place[2]).toLowerCase()]} place`;

  if (/\bwon the\b.*\baward\b/i.test(text)) return 'Award';
  return null;
}

/** The title without what the board already shows: the placing and the year. */
export function getEventName({ title = '', year = '' }) {
  return title
    .replace(/^\w+ place\s*[–—-]\s*/i, '')
    .replace(new RegExp(`\\s+${year}$`), '')
    .replace(/\s+award$/i, '')
    .trim();
}
