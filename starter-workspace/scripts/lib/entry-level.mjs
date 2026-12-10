// Entry-level gate: the job search lists entry-level roles only.
// A posting passes when every required experience statement asks for at most 2 years,
// or for a range that tops out at 3 ("1-3 years", "2–3 years"). A stated minimum of
// 3 years or more ("3 years", "3+", "3-5", "4–6", "5+", "trois années") fails, and so does
// a title that names a level above entry (senior, lead, manager, II, intermediate ...).
// Statements in an "asset / preferred / nice to have" sentence do not count.

export const MAX_ENTRY_MIN_YEARS = 2;
export const MAX_ENTRY_RANGE_TOP = 3;

const NUMBER_WORDS = {
  zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
  twelve: 12, fifteen: 15,
  un: 1, une: 1, deux: 2, trois: 3, quatre: 4, cinq: 5, sept: 7, huit: 8, neuf: 9, dix: 10,
};

export const ABOVE_ENTRY_TITLE =
  /\b(?:senior|sr\.?|lead|principal|director|directrice|directeur|staff|architect|head\s+of|vp|vice[\s-]+president|manager|gestionnaire|supervisor|superviseur|intermediate|interm[ée]diaire|experienced|expert|chief|ii|iii|iv)\b/i;

const NUM = String.raw`(?:\d{1,2}|zero|one|two|three|four|five|six|seven|eight|nine|ten|twelve|fifteen|un|une|deux|trois|quatre|cinq|six|sept|huit|neuf|dix)`;
// "three (3)" / "3" / "three"
const NUM_TOKEN = String.raw`${NUM}(?:\s*\(\s*\d{1,2}\s*\))?`;
const RANGE_SEP = String.raw`\s*(?:-|–|—|to|à|or|ou)\s*`;
const UNIT = String.raw`(?:years?|yrs?|ans|ann[ée]es?)`;

const YEARS_PHRASE = new RegExp(
  String.raw`(?:minimum\s+(?:of\s+)?|at\s+least\s+|au\s+moins\s+|over\s+|more\s+than\s+|plus\s+de\s+)?` +
    String.raw`(${NUM_TOKEN})\s*(\+)?(?:${RANGE_SEP}(${NUM_TOKEN})\s*\+?)?\s*${UNIT}\b(?:['’]s?)?` +
    String.raw`([^.;\n•]{0,90})`,
  "gi",
);

const EXPERIENCE_WORD = /\b(?:experience|exp|expérience|experiencia|working\s+in|work\s+in|background\s+in|in\s+(?:a|an|the)\s+[a-z ]{0,40}role|of\s+(?:professional|relevant|related|progressive|hands-on|practical))\b/i;
// Years that describe a screening or residence period, not the candidate's experience.
const SCREENING_PERIOD = /\b(?:clearance|security\s+screening|background\s+(?:check|information|verification)|lived\s+in|resid(?:ed|ence|ency|ent))\b/i;
const NOT_REQUIREMENT = /\b(?:asset|preferred|nice[\s-]to[\s-]have|bonus|a\s+plus\b|considered\s+an?\s+|atout|souhaitable|un\s+plus|ideally)\b/i;
const NOT_CANDIDATE = /\b(?:founded|history|since|company|organization|organisation|we\s+have|for\s+over|serving|in\s+business|anniversary|contract|term\b|old|age\b|resident|residency|lived|clearance|warranty|program|degree|diploma|bachelor|honours|honors|baccalaur)/i;

function toNumber(token) {
  if (!token) return null;
  const digits = token.match(/\((\s*\d{1,2}\s*)\)/)?.[1] ?? token.match(/^\d{1,2}/)?.[0];
  if (digits) return Number(digits);
  const word = token.trim().toLowerCase().split(/\s+/)[0];
  return word in NUMBER_WORDS ? NUMBER_WORDS[word] : null;
}

function sentenceAround(text, index, length) {
  // Clause level: "3+ years required; agency experience is an asset" keeps the 3+ as required.
  const start = Math.max(
    text.lastIndexOf(".", index) + 1,
    text.lastIndexOf(";", index) + 1,
    text.lastIndexOf("\n", index) + 1,
    text.lastIndexOf("•", index) + 1,
    0,
  );
  const endCandidates = [".", ";", "\n", "•"].map((mark) => text.indexOf(mark, index + length)).filter((value) => value >= 0);
  const end = endCandidates.length ? Math.min(...endCandidates) : text.length;
  return text.slice(start, end).trim();
}

/** Every experience-years statement in the text, with whether it reads as a requirement. */
export function findExperienceRequirements(text = "") {
  const found = [];
  if (!text) return found;
  for (const match of text.matchAll(YEARS_PHRASE)) {
    const min = toNumber(match[1]);
    if (min === null || min > 30) continue;
    const top = toNumber(match[3]);
    const plus = Boolean(match[2]);
    const tail = match[4] ?? "";
    const sentence = sentenceAround(text, match.index, match[0].length);
    const before = text.slice(Math.max(0, match.index - 60), match.index);
    const aboutExperience = EXPERIENCE_WORD.test(tail) || EXPERIENCE_WORD.test(before) || /\bexperience\s*:?\s*$/i.test(before);
    if (!aboutExperience) continue;
    if (NOT_CANDIDATE.test(tail.slice(0, 40)) && !EXPERIENCE_WORD.test(tail.slice(0, 40))) continue;
    if (SCREENING_PERIOD.test(sentence)) continue;
    const required = !NOT_REQUIREMENT.test(sentence);
    found.push({
      min,
      max: top !== null && top >= min ? top : plus ? null : min,
      plus,
      required,
      phrase: sentence.length > 220 ? `${sentence.slice(0, 217)}...` : sentence,
    });
  }
  return found;
}

function aboveEntry(requirement) {
  if (requirement.min > MAX_ENTRY_MIN_YEARS) return true;
  if (requirement.max !== null && requirement.max > MAX_ENTRY_RANGE_TOP) return true;
  return false;
}

/**
 * Entry-level verdict for one posting.
 * status: "pass" (years stated, all within entry level), "skip" (title or years above entry),
 * "unknown" (no description, or no experience-years statement: read the body).
 */
export function entryLevelVerdict({ title = "", description = "" } = {}) {
  const titleMatch = title.match(ABOVE_ENTRY_TITLE);
  // "Junior/Associate ... Manager" style titles still say junior; keep the explicit entry words winning.
  const entryWordInTitle = /\b(?:junior|jr\.?|entry|associate|assistant|intern|co-?op|new\s+grad|graduate|trainee|apprenti|débutant|stagiaire)\b/i.test(title);
  if (titleMatch && !entryWordInTitle) {
    return { status: "skip", reason: `title names a level above entry ("${titleMatch[0]}")`, requirements: findExperienceRequirements(description) };
  }
  const requirements = findExperienceRequirements(description);
  const required = requirements.filter((item) => item.required);
  const blocking = required.filter(aboveEntry);
  if (blocking.length > 0) {
    const worst = blocking.reduce((a, b) => (b.min > a.min ? b : a));
    return { status: "skip", reason: `requires ${worst.min}${worst.max && worst.max !== worst.min ? `–${worst.max}` : worst.plus ? "+" : ""} years: "${worst.phrase}"`, requirements };
  }
  if (!description) return { status: "unknown", reason: "no description: read the posting", requirements };
  if (required.length === 0) return { status: "unknown", reason: "no experience-years requirement found: check the body", requirements };
  return { status: "pass", reason: `entry level (${required.map((item) => item.max && item.max !== item.min ? `${item.min}–${item.max}` : `${item.min}${item.plus ? "+" : ""}`).join(", ")} years)`, requirements };
}
