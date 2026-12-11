import { twinsOf } from './regional.js'
import { a1QuestionFor, makeA1Question } from './a1types.js'
// Builds lessons from content. Pure: no React, no storage, so it runs under node --test.
// Rule numbers (R01...) refer to the workbook's lesson_rules tab.
import { accentKey, normalize, sameAnswer } from './check.js'
import { notByEar } from './by-ear.js'
import { registerOfPlease, registersIn, withPoliteForms } from './polite.js'

export const BUILT_TYPES = new Set(['QT01', 'QT02', 'QT03', 'QT04', 'QT05', 'QT06', 'QT07', 'QT08', 'QT09', 'QT10', 'QT11', 'QT12', 'QT13', 'QT14', 'QT15', 'QT16', 'QT17', 'QT18'])
// Word to image needs at least 3 pictured words to choose between.
const MIN_PICTURES = 3
const pictured = (c) => c.words.filter((w) => w.image_file)
const AUDIO_TYPES = new Set(['QT04', 'QT07', 'QT11'])
// Types where the sentence is heard before it's seen: a line that's confusing by ear never goes here (by-ear.js).
const HEARD_TYPES = new Set(['QT04', 'QT07', 'QT10', 'QT11', 'QT13'])
const MAX_NEW_WORDS = 4 // R01
// R05; 60% since Dan, 2026-11-15 (was 70%). Under it a lesson doesn't count toward its circle, which asks for it again
// later; nothing is ever blocked.
const PASS_SHARE = 0.6
export const LESSON_SIZE = 10

export const passMark = (graded) => Math.ceil(graded * PASS_SHARE)
export const pick = (list, rng) => list[Math.floor(rng() * list.length)]
export function shuffle(list, rng) {
  const out = [...list]
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1))
    ;[out[i], out[j]] = [out[j], out[i]]
  }
  return out
}

const englishTokens = (s) => s.english.replace(/[.,!?;:]/g, ' ').split(/\s+/).filter(Boolean)

// English chips (QT06) as they show in the bank (Dan, 2026-12-05): a sentence's first word loses its capital, so the one
// capitalized chip no longer gives away where the sentence starts; in a line of two sentences ("Hi. How are you?") the
// second one's first word too. Kept: I and its contractions, all-caps words (OK, TV), and names: words capitalized
// somewhere in the course other than at a sentence start. Same tokens as englishTokens, in the same order. French chips
// already go through chipCase.
const englishSentences = (s) => s.english.split(/(?<=[.!?])\s+/).map((part) => part.replace(/[.,!?;:]/g, ' ').split(/\s+/).filter(Boolean))
// Politeness words move (Dan, 2026-12-11; src/lib/polite.js): every accepted answer that has a please-word is also
// accepted with it in the language's other places, and a thank-you sentence first or last. Built per question, so the
// content is untouched. The course id comes from the words (lang_id); capitals stay on words the course writes with a
// capital mid-sentence (names, German nouns, Sie, I), and "right after the verb" knows the course's verbs.
const politeHelp = new WeakMap()
const politeOf = (c) => {
  const all = c.allSentences ?? c.sentences
  if (politeHelp.has(all)) return politeHelp.get(all)
  const words = c.allWords ?? c.words ?? []
  const caps = new Set()
  for (const x of all) for (const text of [x.french, x.english]) {
    for (const part of String(text).split(/(?<=[.!?])\s+/)) part.replace(/[.,!?;:¿¡"“”„«»]/g, ' ').split(/\s+/).filter(Boolean).slice(1).forEach((t) => { if (/^\p{Lu}/u.test(t)) caps.add(t) })
  }
  const verbs = new Set(words.filter((w) => w.part_of_speech === 'Verb').map((w) => String(w.form).toLowerCase()))
  const help = { course: words[0]?.lang_id ?? 'fr', keepsCapital: (t) => (caps.has(t) && !verbs.has(String(t).toLowerCase())) || /^I($|['’])/.test(t), isVerb: (t) => verbs.has(String(t).toLowerCase()) }
  politeHelp.set(all, help)
  return help
}
export const politeAccepted = (c, list, english, side) => {
  const h = politeOf(c)
  return withPoliteForms(list, side === 'en' ? 'en' : h.course, { english, keepsCapital: h.keepsCapital, isVerb: h.isVerb })
}
const courseNames = new WeakMap()
const namesIn = (c) => {
  const all = c.allSentences ?? c.sentences
  if (!courseNames.has(all)) courseNames.set(all, new Set(all.flatMap((x) => englishSentences(x).flatMap((words) => words.slice(1).filter((t) => /^\p{Lu}/u.test(t))))))
  return courseNames.get(all)
}
const keepsCapital = (c, t) => /^I($|['’])/.test(t) || /^\p{Lu}{2}/u.test(t) || namesIn(c).has(t)
const englishChips = (c, s) => englishSentences(s).flatMap((words) => words.map((t, i) => (i > 0 || keepsCapital(c, t) ? t : t.charAt(0).toLowerCase() + t.slice(1))))

export function indexContent(t) {
  const swBySentence = new Map()
  for (const sw of t.sentence_words) {
    if (!swBySentence.has(sw.sentence_id)) swBySentence.set(sw.sentence_id, [])
    swBySentence.get(sw.sentence_id).push(sw)
  }
  for (const rows of swBySentence.values()) rows.sort((a, b) => a.position - b.position)
  // Words a typo must never land on (Dan, 2026-11-16): every word the course teaches, not just this circle's, so a slip
  // that spells another course word ("un" for "une") is a wrong word, never a typo.
  const vocabulary = {
    fr: new Set([...t.sentence_words.map((sw) => sw.surface), ...(t.allWords ?? t.words ?? []).map((w) => w.form)].flatMap((x) => normalize(x, 'fr').split(' '))),
    en: new Set(t.sentences.flatMap((s) => normalize(s.english, 'en').split(' '))),
  }
  const qaByQuestion = new Map()
  for (const q of t.qa_answers) {
    if (!qaByQuestion.has(q.question_sentence_id)) qaByQuestion.set(q.question_sentence_id, [])
    qaByQuestion.get(q.question_sentence_id).push(q.answer_sentence_id)
  }
  const contrast = new Map()
  for (const u of t.units) {
    for (const set of String(u.contrast_sets ?? '').split(';').map((x) => x.trim()).filter(Boolean)) {
      const forms = set.split('|')
      for (const f of forms) contrast.set(f, forms.filter((x) => x !== f))
    }
  }
  // New words arrive in the order the workbook's sentences first use them.
  const wordOrder = []
  for (const s of t.sentences) {
    for (const row of swBySentence.get(s.sentence_id) ?? []) {
      if (row.word_id && !wordOrder.includes(row.word_id)) wordOrder.push(row.word_id)
    }
  }
  return {
    ...t,
    swBySentence, vocabulary, qaByQuestion, contrast, wordOrder,
    // QT09 answers can come from earlier units (Oui., Non.), so lookups reach every sentence.
    sentenceById: new Map((t.allSentences ?? t.sentences).map((s) => [s.sentence_id, s])),
    wordById: new Map(t.words.map((w) => [w.word_id, w])),
    typeById: new Map(t.question_types.map((q) => [q.type_id, q])),
    roundByNumber: new Map(t.rounds.map((r) => [r.round, r])),
  }
}

// One unit's lessons (R21): its own sentences plus any it borrows (decisions: borrow), and the words of this unit
// and the ones before it. Sentences and words of QT09 answers from other units come along for lookups.
export function contentForUnit(t, unitId) {
  const unit = t.units.find((u) => u.unit_id === unitId)
  // A sentence using a word that isn't in the word list (one turned off, like copine) is left out: its meaning can't be
  // shown, and it can never be met (2026-11-13).
  const listed = new Set(t.words.map((w) => w.word_id))
  const unlisted = new Set(t.sentence_words.filter((r) => r.word_id && !listed.has(r.word_id)).map((r) => r.sentence_id))
  const ids = new Set([...t.sentences.filter((s) => s.unit_id === unitId).map((s) => s.sentence_id), ...(unit.borrowed_sentence_ids ?? [])].filter((id) => !unlisted.has(id)))
  const qa = t.qa_answers.filter((q) => ids.has(q.question_sentence_id))
  const withAnswers = new Set([...ids, ...qa.map((q) => q.answer_sentence_id)])
  // Earlier units, never another topic pack (a pack is one choice among several).
  const earlier = new Set(t.units.filter((u) => u.order <= unit.order && (u.is_topic_pick !== 'yes' || u.unit_id === unitId)).map((u) => u.unit_id))
  const usedHere = new Set(t.sentence_words.filter((r) => ids.has(r.sentence_id)).map((r) => r.word_id))
  return indexContent({
    ...t, unit_id: unitId, mix: unit.mix ?? '', allSentences: t.sentences, allWords: t.allWords ?? t.words,
    sentences: t.sentences.filter((s) => ids.has(s.sentence_id)),
    // Plus any later word the unit's own sentences use (a help circle borrows a few, 2026-11-10); never new here.
    words: t.words.filter((w) => earlier.has(w.first_unit) || usedHere.has(w.word_id)),
    sentence_words: t.sentence_words.filter((r) => withAnswers.has(r.sentence_id)),
    accepted_answers: t.accepted_answers.filter((a) => ids.has(a.sentence_id)),
    qa_answers: qa,
  })
}

// ---------- The mix for a round: workbook mix, then Phase 1 fallbacks, then Can't listen / speak swaps ----------
function swapRule(c, setting, type, round) {
  return c.cant_swaps.find((x) => x.setting === setting && x.type === type && round >= x.rule.from && round <= x.rule.to)?.rule ?? null
}

// Speaking questions are low value for now (Dan, 2026-11-12, batch 4): far fewer of them, and their slots go to graded
// types, Answer the Question first. Per round and mix: how many speaking slots per 10 stay, and the type the rest
// become. The workbook's round_type_mix keeps its rows; this is applied on top, for every course.
export const SPEAKING_SHIFT = {
  '1:': { keep: 0, to: 'QT03' }, '2:': { keep: 0, to: 'QT06' }, '3:': { keep: 1, to: 'QT09' }, '4:': { keep: 1, to: 'QT09' }, '5:': { keep: 1, to: 'QT09' },
  '1:vocab': { keep: 0, to: 'QT02' }, '2:vocab': { keep: 0, to: 'QT18' }, '3:vocab': { keep: 0, to: 'QT18' }, '4:vocab': { keep: 0, to: 'QT12' }, '5:vocab': { keep: 0, to: 'QT12' },
}
const SPEAKING = new Set(['QT10', 'QT13'])
// Reading in rounds 4 and 5 (2026-11-13: it was 0%): one Type in the language slot becomes Build in English, which is
// a reading question there (listen-first is off from round 4, LISTEN_FIRST_RATE), so reading is about 20%.
export const READING_SHIFT = { '4:': { from: 'QT12', to: 'QT06' }, '5:': { from: 'QT12', to: 'QT06' } }
function mixRows(c, round) {
  let rows = c.round_type_mix.filter((x) => x.round === round && (x.mix ?? '') === (c.mix ?? ''))
  const shift = SPEAKING_SHIFT[`${round}:${c.mix ?? ''}`]
  if (shift) {
    rows = rows.flatMap((m) => {
      if (!SPEAKING.has(m.type_id)) return [m]
      const kept = Math.min(shift.keep, m.questions_per_10)
      return [{ ...m, questions_per_10: kept }, { ...m, type_id: shift.to, questions_per_10: m.questions_per_10 - kept, notes: `from ${m.type_id} (speaking shift)` }]
    })
  }
  const reading = READING_SHIFT[`${round}:${c.mix ?? ''}`]
  const from = reading && rows.find((m) => m.type_id === reading.from && m.questions_per_10 >= 2)
  if (from) rows = [...rows.map((m) => (m === from ? { ...m, questions_per_10: m.questions_per_10 - 1 } : m)), { ...from, type_id: reading.to, questions_per_10: 1, notes: `from ${reading.from} (reading shift)` }]
  return rows
}
// Listen-first (Pick the Meaning and Build in English heard before they're read) on only part of those questions, so
// listening is about 45% of rounds 1 and 2 and the rest is reading (2026-11-13: it was 56 to 64%); none from round 4,
// where those questions are the round's reading. The lesson marks each question (q.listenFirst; Lesson.jsx).
export const LISTEN_FIRST_RATE = { 1: 0.6, 2: 0.3, 3: 1, 4: 0, 5: 0 }

// One entry per question slot, with the workbook type it came from (swapped_from in runtime_schema).
export function mixSlots(c, round, { cantListen = false, cantSpeak = false } = {}) {
  const out = []
  // A vocabulary circle (units.mix 'vocab', A1 Complete 9) has its own word-focused mix; every other circle the main one.
  for (const m of mixRows(c, round)) {
    let type = m.type_id
    // A type not built yet, or word to image in a unit with too few pictures, takes its phase1_fallbacks row.
    // Answer the question in a unit with no question pairs (the topic packs) does the same.
    const noPairs = type === 'QT09' && c.qaByQuestion.size === 0
    if (!BUILT_TYPES.has(type) || (type === 'QT02' && pictured(c).length < MIN_PICTURES) || noPairs) {
      type = c.phase1_fallbacks.find((f) => f.round === round && f.missing_type === type && !String(f.status ?? '').startsWith('off'))?.substitute_type ?? type
    }
    if (cantSpeak) type = swapRule(c, 'cant_speak_now', type, round)?.type ?? type
    if (cantListen) type = swapRule(c, 'cant_listen_now', type, round)?.type ?? type
    for (let i = 0; i < m.questions_per_10; i++) out.push({ type, from: m.type_id })
  }
  return out
}

export function effectiveMix(c, round, settings = {}) {
  const out = new Map()
  for (const s of mixSlots(c, round, settings)) out.set(s.type, (out.get(s.type) ?? 0) + 1)
  return [...out].map(([type, n]) => ({ type, n }))
}

const inRounds = (c, type, round) => {
  const t = c.typeById.get(type)
  return Boolean(t) && round >= t.first_round && round <= t.last_round
}

// ---------- Chips and variants ----------
function chipDistractorCount(type, round) {
  if (type === 'QT06') return 2
  return { 1: 1, 2: 1, 3: 2, 4: 4, 5: 4 }[round] // rounds tab: 1 for QT07 in round 2, 2 in round 3, 4 after
}

// R17: a variant that lists rounds in use_in_rounds is the only one of its type in those rounds; variants with it
// empty rotate in rounds no listed variant covers. "cant_listen_now only" is used under that setting, and only then.
const coversRound = (v, round) => {
  const m = String(v.use_in_rounds ?? '').match(/^(\d)(?:-(\d))?$/)
  return Boolean(m) && round >= Number(m[1]) && round <= Number(m[2] ?? m[1])
}
function variantFor(c, type, round, rng, last, { cantListen = false } = {}) {
  const live = c.variants.filter((v) => v.type_id === type && v.status === 'live')
  const forSetting = live.filter((v) => / only$/.test(String(v.use_in_rounds)))
  const setting = cantListen && forSetting.find((v) => String(v.use_in_rounds).startsWith('cant_listen_now'))
  if (setting) return setting.variant_id
  const normal = live.filter((v) => !forSetting.includes(v))
  const listed = normal.filter((v) => coversRound(v, round))
  let options = listed.length ? listed : normal.filter((v) => !v.use_in_rounds)
  if (!options.length) options = normal // a re-ask a round past every listed range
  const fresh = options.filter((v) => v.variant_id !== last?.[type])
  return pick(fresh.length ? fresh : options, rng).variant_id
}

const frenchKey = (s) => normalize(s.french, 'fr')
const wordIds = (c, s) => (c.swBySentence.get(s.sentence_id) ?? []).map((sw) => sw.word_id).filter(Boolean)

// Closest other sentences first: shared words, then similar length. Never a sentence that says the same
// words (a question and its statement sound and read nearly alike).
function similarSentences(c, s, rng, n, pool, usable = () => true) {
  const own = new Set(wordIds(c, s))
  const rank = (list) => shuffle(list, rng)
    .filter((x) => x.sentence_id !== s.sentence_id && frenchKey(x) !== frenchKey(s) && usable(x))
    .map((x) => {
      const ids = wordIds(c, x)
      return { x, score: ids.filter((id) => own.has(id)).length - Math.abs(ids.length - own.size) * 0.5 }
    })
    .sort((a, b) => b.score - a.score)
    .map(({ x }) => x)
  const fromPool = rank(pool)
  const rest = fromPool.length >= n ? [] : rank(c.sentences).filter((x) => !fromPool.includes(x))
  // Two sentences can share an English line or a French key ("Horses are animals."), so each choice must be distinct in both.
  const out = []
  for (const x of [...fromPool, ...rest]) {
    if (out.length >= n) break
    if (!sameAnswer(x.english, s.english, 'en') && !out.some((o) => sameAnswer(o.english, x.english, 'en') || frenchKey(o) === frenchKey(x))) out.push(x)
  }
  return out
}

// The first of each accent-free key, in order (a before à when a comes first).
function distinctByAccent(forms) {
  const seen = new Set()
  return forms.filter((f) => { const k = accentKey(f, 'fr'); if (seen.has(k)) return false; seen.add(k); return true })
}

// R03: the first wrong chip is the contrast of a word in the sentence (un for une, es for suis) when there is one.
function frenchChipDistractors(c, rows, n, rng) {
  // By accent-free key: a wrong chip never differs from a needed one, or another wrong one, only by an accent.
  const needed = new Set(rows.map((r) => accentKey(r.surface, 'fr')))
  const own = rows.map((r) => c.wordById.get(r.word_id)).filter(Boolean)
  // A please-word of one register only beside a verb or pronoun of that register (Dan, 2026-12-11): a random
  // s'il te plaît under a vous sentence would be offered with no tile to make it right.
  const course = politeOf(c).course
  const speaks = registersIn(rows.map((r) => r.surface), course)
  const fits = (form) => { const reg = registerOfPlease(form, course); return !reg || speaks.has(reg) }
  const contrasts = shuffle(own.flatMap((w) => c.contrast.get(w.form) ?? []), rng).filter((f) => !needed.has(accentKey(f, 'fr')) && fits(f))
  const rank = (w) => (own.some((o) => o.part_of_speech === w.part_of_speech && o.gender === w.gender) ? 0
    : own.some((o) => o.part_of_speech === w.part_of_speech) ? 1 : 2)
  const others = shuffle(c.words.filter((w) => !needed.has(accentKey(w.form, 'fr')) && fits(w.form)), rng).sort((a, b) => rank(a) - rank(b)).map((w) => w.form)
  return distinctByAccent([...contrasts, ...others]).slice(0, n)
}

function englishChipDistractors(c, s, n, rng) {
  const needed = new Set(englishTokens(s).map((t) => t.toLowerCase()))
  const seen = new Set()
  const out = []
  for (const x of shuffle(c.sentences, rng)) {
    for (const t of englishChips(c, x)) {
      const key = t.toLowerCase()
      if (!needed.has(key) && !seen.has(key) && out.length < n) { seen.add(key); out.push(t) }
    }
  }
  return out
}

// ---------- One question ----------
export function supports(c, type, s, round) {
  if (HEARD_TYPES.has(type) && notByEar(s)) return false
  const rows = c.swBySentence.get(s.sentence_id) ?? []
  if (type === 'QT05') return rows.length >= 2 && rows.some((r) => r.word_id && c.wordById.has(r.word_id)) // a blank needs a word this circle knows
  if (type === 'QT09') return (c.qaByQuestion.get(s.sentence_id)?.length ?? 0) > 0
  if (type === 'QT07' || type === 'QT08') return rows.length >= 2 || chipDistractorCount(type, round) > 0
  return true
}

// The French split into plain text and tappable words, so hints and the blank line up with the sentence.
export function segmentFrench(c, s) {
  const out = []
  let at = 0
  const lower = s.french.toLowerCase()
  for (const row of c.swBySentence.get(s.sentence_id) ?? []) {
    const found = lower.indexOf(String(row.surface).toLowerCase(), at)
    if (found < 0) continue
    if (found > at) out.push({ text: s.french.slice(at, found) })
    const end = found + String(row.surface).length
    const word = c.wordById.get(row.word_id)
    out.push({ text: s.french.slice(found, end), word_id: row.word_id || undefined, hint: row.hint_override || word?.hint || undefined })
    at = end
  }
  if (at < s.french.length) out.push({ text: s.french.slice(at) })
  return out
}

// A native speaker's recording from the Phase 4 check plays first, then Lingua Libre's, then the device voice.
export const recordingOf = (s) => s?.native_recording?.audio_file ?? s?.lingua_libre?.audio_file ?? null
// A word's own recording (Lingua Libre, content sweep part 3), else a one-word sentence's recording, else none (TTS).
export const wordRecordingOf = (c, w) => w?.lingua_libre?.audio_file ?? recordingOf(c.sentences.find((s) => recordingOf(s) && normalize(s.french, 'fr') === normalize(w.form, 'fr'))) ?? null
// A recording carries its speaker (native checker or Lingua Libre username), for the speaker's picture (voice-gender.js).
const speakerOf = (s) => (s?.native_recording?.audio_file ? s.native_recording.speaker : s?.lingua_libre?.audio_file ? s.lingua_libre.speaker : null) ?? null
const audioOf = (s) => ({ sentence_id: s.sentence_id, french: s.french, file: recordingOf(s), speaker: speakerOf(s) })
const answersFor = (c, s, direction) => c.accepted_answers.filter((a) => a.sentence_id === s.sentence_id && a.direction === direction).map((a) => a.answer)
const chipCase = (row) => (row.notes === 'name' ? row.surface : String(row.surface).toLowerCase())

export function makeQuestion(c, type, s, round, rng, last, { cantListen = false, pool = c.sentences } = {}) {
  const variant = variantFor(c, type, round, rng, last, { cantListen })
  if (last) last[type] = variant
  const base = {
    qid: `${type}-${s.sentence_id}-${Math.floor(rng() * 1e9)}`, type, variant, round, skill: c.typeById.get(type).skill,
    sentence_id: s.sentence_id, french: s.french, english: s.english, course: politeOf(c).course,
    segments: segmentFrench(c, s), audio: audioOf(s),
    ...(notByEar(s) ? { notByEar: true } : {}), // never listen-first (Lesson.jsx)
  }
  const meaningChoices = () => {
    // Never a choice that is also right: not the answer in other words or punctuation, nor any accepted meaning (2026-11-13).
    const okMeanings = politeAccepted(c, [s.english, ...answersFor(c, s, 'fr_to_en')], s.english, 'en')
    const others = similarSentences(c, s, rng, 2, pool, (x) => !okMeanings.some((m) => sameAnswer(x.english, m, 'en')))
    return shuffle([s.english, ...others.map((x) => x.english)], rng)
  }
  if (type === 'QT03') return { ...base, choices: meaningChoices(), answer: s.english, shown: s.english }
  if (type === 'QT04') {
    if (variant === 'V0404') return { ...base, choices: meaningChoices(), answer: s.english, shown: s.french }
    const others = similarSentences(c, s, rng, 2, pool, (x) => !notByEar(x))
    return { ...base, audioChoices: shuffle([s, ...others], rng).map(audioOf), answer: s.sentence_id, shown: s.french }
  }
  if (type === 'QT05') {
    const rows = c.swBySentence.get(s.sentence_id).filter((r) => r.word_id && c.wordById.has(r.word_id))
    const contrastRows = rows.filter((r) => c.contrast.has(c.wordById.get(r.word_id)?.form))
    const blankRow = pick(contrastRows.length && rng() < 0.7 ? contrastRows : rows, rng)
    const blankIndex = base.segments.findIndex((seg) => seg.word_id === blankRow.word_id)
    const word = c.wordById.get(blankRow.word_id)
    const choiceTotal = round >= 3 ? 4 : 3
    const inSentence = new Set(rows.map((r) => r.word_id))
    const rank = (w) => (w.part_of_speech === word.part_of_speech && w.gender === word.gender ? 0 : w.part_of_speech === word.part_of_speech ? 1 : 2)
    const others = shuffle(c.words.filter((w) => !inSentence.has(w.word_id)), rng).sort((a, b) => rank(a) - rank(b)).map((w) => w.form)
    const partners = (c.contrast.get(word.form) ?? []).filter((f) => !rows.some((r) => c.wordById.get(r.word_id)?.form === f))
    const answer = base.segments[blankIndex].text.toLowerCase()
    // Never two choices one accent apart (ou/où): lenient checking would take either for the other.
    const distractors = distinctByAccent([answer, ...partners, ...others]).slice(1, choiceTotal)
    return { ...base, blankIndex, choices: shuffle([answer, ...distractors], rng), answer, shown: s.french }
  }
  if (type === 'QT06') {
    const accepted = politeAccepted(c, [s.english, ...answersFor(c, s, 'fr_to_en')], s.english, 'en')
    if (variant === 'V0602') return { ...base, lang: 'en', typed: true, accepted, shown: s.english }
    return { ...base, lang: 'en', chips: shuffle([...englishChips(c, s), ...englishChipDistractors(c, s, chipDistractorCount(type, round), rng)], rng), accepted, shown: s.english }
  }
  if (type === 'QT07' || type === 'QT08') {
    const rows = c.swBySentence.get(s.sentence_id) ?? []
    const accepted = type === 'QT07' ? [s.french] : politeAccepted(c, [s.french, ...answersFor(c, s, 'en_to_fr')], s.english)
    return { ...base, lang: 'fr', chips: shuffle([...rows.map(chipCase), ...frenchChipDistractors(c, rows, chipDistractorCount(type, round), rng)], rng), accepted, shown: s.french }
  }
  if (type === 'QT09') {
    // R04: any listed answer counts. The first row is the one shown, and the one the chips can build.
    // The fullest answer is the one shown and the one the chips build.
    const answers = c.qaByQuestion.get(s.sentence_id).map((id) => c.sentenceById.get(id))
      .sort((a, b) => wordIds(c, b).length - wordIds(c, a).length)
    const primary = answers[0]
    const q = {
      ...base, lang: 'fr', accepted: [...new Set(answers.flatMap((a) => politeAccepted(c, [a.french], a.english)))], shown: primary.french,
      answers: answers.map((a) => ({ french: a.french, english: a.english, audio: audioOf(a) })),
    }
    // Round 5 is keyboard only, including the written-out question under Can't listen now.
    if (variant === 'V0902' || round >= 5) return { ...q, typed: true }
    const rows = c.swBySentence.get(primary.sentence_id) ?? []
    return { ...q, chips: shuffle([...rows.map(chipCase), ...frenchChipDistractors(c, rows, chipDistractorCount(type, round), rng)], rng) }
  }
  // Speaking (never graded): repeat what you hear (QT10), speak and compare (QT13). "Native" only with a real recording (R11).
  if (type === 'QT10' || type === 'QT13') return { ...base, speaking: true, native: Boolean(recordingOf(s)), shown: s.french }
  if (type === 'QT11') return { ...base, lang: 'fr', accepted: [s.french], shown: s.french }
  return { ...base, lang: 'fr', accepted: politeAccepted(c, [s.french, ...answersFor(c, s, 'en_to_fr')], s.english), shown: s.french } // QT12
}

// A word gets a native recording when a one-word sentence has one; otherwise browser speech.
// Word to image (QT02): V0201 shows the French word and three pictures; V0202 the English word and four pictures
// labelled in French. Only words already met or new in this lesson, and only pictured ones.
const hintCore = (h) => String(h ?? '').toLowerCase().replace(/\(.*?\)/g, '').replace(/[^\p{L}\p{N}' ]/gu, ' ').replace(/\s+/g, ' ').trim()
// A cognate reads the same as its meaning (sandwich = sandwich, téléphone = telephone): no pair to match, so Match Pairs
// leaves it out (2026-11-13).
const foldWord = (t) => String(t ?? '').toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/\(.*?\)/g, '').replace(/[^\p{L}' ]/gu, ' ').replace(/\s+/g, ' ').trim()
export const isCognate = (w) => String(w?.hint ?? '').split(/[,;]/).map(foldWord).includes(foldWord(w?.form))
export function makeWordImage(c, word, pool, round, rng, last) {
  let variant = variantFor(c, 'QT02', round, rng, last)
  if (variant === 'V0202' && pool.length < 4) variant = 'V0201'
  if (last) last.QT02 = variant
  const n = variant === 'V0202' ? 4 : 3
  // Every picture and every meaning once (2026-11-13: bleu and bleue share a picture; ami and amie a meaning).
  const others = []
  const seenImages = new Set([word.image_file]), seenMeanings = new Set([hintCore(word.hint)]), seenForms = new Set([accentKey(word.form, 'fr')])
  for (const w of shuffle(pool.filter((x) => x.word_id !== word.word_id), rng)) {
    if (others.length >= n - 1) break
    // No two labels one accent apart either (Dan, 2026-11-16: da and dà never in one choice set).
    if (seenImages.has(w.image_file) || seenMeanings.has(hintCore(w.hint)) || seenForms.has(accentKey(w.form, 'fr'))) continue
    others.push(w); seenImages.add(w.image_file); seenMeanings.add(hintCore(w.hint)); seenForms.add(accentKey(w.form, 'fr'))
  }
  const fileFor = (w) => wordRecordingOf(c, w)
  return {
    qid: `QT02-${word.word_id}-${Math.floor(rng() * 1e9)}`, type: 'QT02', variant, round, skill: c.typeById.get('QT02').skill,
    word_ids: [word.word_id], word_id: word.word_id, form: word.form, hint: word.hint,
    audio: { french: word.form, file: fileFor(word) },
    // alt: what the picture shows, in English, so a screen reader can answer (WCAG 1.1.1).
    choices: shuffle([word, ...others], rng).map((w) => ({ word_id: w.word_id, image: `/images/${w.image_file}`, label: variant === 'V0202' ? w.form : null, alt: w.hint })),
    answer: word.word_id, shown: `${word.form} = ${word.hint}`,
  }
}

export function makeMatchPairs(c, words, round, rng) {
  const fileFor = (w) => wordRecordingOf(c, w)
  // Never two words one accent apart on one board (Dan, 2026-11-16: Italian da and dà, French ou and où): the later one
  // waits for another board, and the board runs a pair short.
  const forms = new Set()
  words = words.filter((w) => { const k = accentKey(w.form, 'fr'); if (forms.has(k)) return false; forms.add(k); return true })
  const pairs = words.map((w) => ({ word_id: w.word_id, form: w.form, hint: w.hint, audio: { french: w.form, file: fileFor(w) } }))
  return {
    qid: `QT01-${words.map((w) => w.word_id).join('')}-${Math.floor(rng() * 1e9)}`, type: 'QT01', round, skill: c.typeById.get('QT01').skill,
    variant: words.length < 5 ? 'V0102' : 'V0101', // R01: the 4-pair variant when fewer than 5 words are available
    word_ids: words.map((w) => w.word_id), pairs, meanings: shuffle(pairs.map((p) => p.hint), rng),
    shown: pairs.map((p) => `${p.form} = ${p.hint}`).join(', '),
  }
}

// QT18 Type the word (A1 Complete 9): the English meaning, and the picture where there is one; the course word typed.
// A noun is right with or without an article.
const ARTICLES = { fr: ['le', 'la', "l'", 'les', 'un', 'une', 'des'], es: ['el', 'la', 'los', 'las', 'un', 'una', 'unos', 'unas'], de: ['der', 'die', 'das', 'den', 'dem', 'ein', 'eine', 'einen'], it: ['il', 'lo', 'la', "l'", 'i', 'gli', 'le', 'un', 'uno', 'una', "un'"], pt: ['o', 'a', 'os', 'as', 'um', 'uma', 'uns', 'umas'], nl: ['de', 'het', 'een'], pl: [], no: ['en', 'ei', 'et'], da: ['en', 'et'], sv: ['en', 'ett'] }
export function makeTypeWord(c, word, round, rng) {
  const articles = word.part_of_speech === 'Noun' ? ARTICLES[word.lang_id] ?? [] : []
  return {
    qid: `QT18-${word.word_id}-${Math.floor(rng() * 1e9)}`, type: 'QT18', variant: 'QT18-1', round, skill: 'writing', lang: 'fr',
    word_ids: [word.word_id], word_id: word.word_id, form: word.form, hint: word.hint, english: word.hint,
    image: word.image_file ? `/images/${word.image_file}` : null,
    // The Spain twin of a Mexican word counts too (coche for carro; src/lib/regional.js), with or without an article.
    accepted: [word.form, ...twinsOf(word.lang_id, word.form)].flatMap((f) => [f, ...articles.map((a) => (a.endsWith("'") ? `${a}${f}` : `${a} ${f}`))]),
    audio: { french: word.form, file: wordRecordingOf(c, word) }, shown: `${word.form} = ${word.hint}`,
  }
}

// ---------- A lesson ----------
const seenCount = (map, id) => map?.[id] ?? 0
const leastSeen = (list, idOf, seen, rng) => shuffle(list, rng).sort((a, b) => seenCount(seen, idOf(a)) - seenCount(seen, idOf(b)))

// R01: up to 4 unmet words, and the sentences made only of met words and those.
// In a unit's lessons only the unit's own words are new (R01); words from earlier units are always allowed, since the
// tree, or placement, has already brought the learner past them.
const ownWord = (c, id) => !c.unit_id || c.wordById.get(id)?.first_unit === c.unit_id
// Word order fix (2026-11-13): a word a help circle borrows from a later circle isn't known yet either, so it counts as
// new, toward the 4, and is introduced on the board like the circle's own; and a sentence using a word that isn't in the
// word list (one turned off, like copine) is never used, since its meaning can't be shown.
// Early (no locks, Dan 2026-11-15): a circle opened before the ones above it are done treats the earlier circles' words
// its own sentences use, and the learner hasn't met, the way a help circle treats the words it borrows: new, toward
// the 4, introduced with their meanings.
export function lessonScope(c, known, round, { early = false } = {}) {
  const order = new Map((c.units ?? []).map((u) => [u.unit_id, u.order]))
  const mine = order.get(c.unit_id) ?? Infinity
  const listed = (id) => c.wordById.has(id)
  // A topic pack's word in a main circle (French Part 5 borrows maison, mère, travail; 2026-11-15) is new too unless
  // the learner met it in that pack: packs are one choice among several, so the path can't count on them.
  const pack = new Set((c.units ?? []).filter((u) => u.is_topic_pick === 'yes' && u.unit_id !== c.unit_id).map((u) => u.unit_id))
  const usedHere = early ? new Set(c.sentences.flatMap((s) => (c.swBySentence.get(s.sentence_id) ?? []).map((r) => r.word_id).filter(Boolean))) : null
  const toIntroduce = (id) => listed(id) && (ownWord(c, id) || (order.get(c.wordById.get(id).first_unit) ?? Infinity) > mine || pack.has(c.wordById.get(id).first_unit) || Boolean(usedHere?.has(id)))
  // Two new words with one meaning (bleu and bleue) can't share a board, so the second waits for the next lesson.
  // Nor can two one accent apart (Polish daje and daję, 2026-11-22): makeMatchPairs keeps only the first on a board, and
  // the other was then met first in a sentence, unintroduced.
  const newWords = []
  const meanings = new Set(), forms = new Set()
  for (const id of c.wordOrder) {
    if (newWords.length >= MAX_NEW_WORDS) break
    if (!toIntroduce(id) || known.has(id)) continue
    const m = hintCore(c.wordById.get(id).hint), f = accentKey(c.wordById.get(id).form, 'fr')
    if (meanings.has(m) || forms.has(f)) continue
    meanings.add(m); forms.add(f); newWords.push(id)
  }
  const allowed = new Set([...known, ...c.wordOrder.filter((id) => !toIntroduce(id)), ...newWords])
  const sentences = c.sentences.filter((s) => s.max_round >= round && (c.swBySentence.get(s.sentence_id) ?? []).every((r) => !r.word_id || c.wordById.has(r.word_id)) && wordIds(c, s).every((id) => allowed.has(id)))
  return { newWords, allowed, sentences }
}

function pickWordSet(c, scope, seenWords, used, rng, first = null) {
  const out = []
  const hints = new Set()
  const take = (list) => {
    for (const w of list) {
      if (out.length < 5 && !hints.has(hintCore(w.hint)) && !out.includes(w) && !isCognate(w)) { out.push(w); hints.add(hintCore(w.hint)) }
    }
  }
  if (first && c.wordById.has(first)) take([c.wordById.get(first)])
  take(scope.newWords.map((id) => c.wordById.get(id)).filter((w) => !used.has(w.word_id)))
  const ordered = leastSeen(c.words.filter((w) => scope.allowed.has(w.word_id)), (w) => w.word_id, seenWords, rng)
  take(ordered.filter((w) => !used.has(w.word_id)))
  take(ordered)
  out.forEach((w) => used.add(w.word_id))
  return out
}

// Round-robin across types so the same type doesn't run together. The mix keeps its order, so match pairs
// comes first and new words meet the learner there.
function interleave(slots) {
  const groups = new Map()
  for (const s of slots) groups.set(s.type, [...(groups.get(s.type) ?? []), s])
  const left = [...groups.values()]
  const out = []
  while (left.some((g) => g.length)) {
    for (const g of left) if (g.length) out.push(g.shift())
  }
  return out
}

function constraint(type) {
  return { QT09: 4, QT05: 3, QT07: 2, QT08: 2, QT06: 2, QT01: 1 }[type] ?? 0
}

// retry = the failed lesson's questions: same items, new types where the round allows it.
// carry = a missed item from the last lesson, which takes one slot at its original type (R07).
export function buildLesson(c, { round, seen = {}, known = new Set(), settings = {}, rng = Math.random, retry = null, carry = null, unit_id = 'U01', early = false }) {
  const slotList = interleave(mixSlots(c, round, settings))
  const slots = slotList.map((x) => x.type)
  const scope = lessonScope(c, known, round, { early })
  const opts = { cantListen: settings.cantListen, pool: scope.sentences }
  const last = {}
  const counts = { ...(seen.sentences ?? {}) }
  const usedPairs = new Set()
  const usedWords = new Set()
  const assigned = new Array(slots.length)
  const retrySentences = retry?.filter((q) => q.sentence_id).map((q) => ({ s: c.sentenceById.get(q.sentence_id), before: q.type }))
  const retryWords = retry?.filter((q) => q.type === 'QT01').map((q) => q.word_ids.map((id) => c.wordById.get(id)))
  const usedPictures = new Set()
  const usedTyped = new Set()
  let carryWord = !retry && carry?.word_id ? carry.word_id : null

  // Most constrained types choose first, so one-word sentences stay available for the types that can use them.
  const order = slots.map((type, i) => ({ type, i })).sort((a, b) => constraint(b.type) - constraint(a.type))
  for (const slot of order) {
    let { type } = slot
    const { i } = slot
    if (type === 'QT02') {
      // New words first, then the least seen; with fewer than 3 pictured words met, the slot takes the fallback.
      const pool = c.words.filter((w) => w.image_file && scope.allowed.has(w.word_id))
      const fresh = pool.filter((w) => !usedPictures.has(w.word_id))
      if (pool.length >= MIN_PICTURES && fresh.length) {
        const word = [...fresh.filter((w) => scope.newWords.includes(w.word_id)), ...leastSeen(fresh, (w) => w.word_id, seen.words, rng)][0]
        usedPictures.add(word.word_id)
        assigned[i] = makeWordImage(c, word, pool, round, rng, last)
        continue
      }
      type = c.phase1_fallbacks.find((f) => f.round === round && f.missing_type === 'QT02' && !String(f.status ?? '').startsWith('off'))?.substitute_type ?? 'QT03'
    }
    if (type === 'QT18') {
      // The circle's own words already met, the least seen first; a retry asks the same words again.
      const again = retry?.find((q) => q.type === 'QT18' && !usedTyped.has(q.word_id))
      const own = c.words.filter((w) => ownWord(c, w.word_id) && w.hint && scope.allowed.has(w.word_id) && !scope.newWords.includes(w.word_id))
      const pool = own.length ? own : c.words.filter((w) => ownWord(c, w.word_id) && w.hint)
      const word = again ? c.wordById.get(again.word_id) : leastSeen(pool.filter((w) => !usedTyped.has(w.word_id)), (w) => w.word_id, seen.words, rng)[0] ?? leastSeen(pool, (w) => w.word_id, seen.words, rng)[0]
      if (word) { usedTyped.add(word.word_id); assigned[i] = makeTypeWord(c, word, round, rng); continue }
      type = 'QT12'
    }
    if (type === 'QT01') {
      const words = retryWords?.length ? retryWords.shift() : pickWordSet(c, scope, seen.words, usedWords, rng, carryWord)
      carryWord = null
      assigned[i] = makeMatchPairs(c, words, round, rng)
      continue
    }
    let s
    if (retrySentences) {
      const fits = retrySentences.filter((x) => supports(c, type, x.s, round))
      const fresh = fits.find((x) => x.before !== type) ?? fits[0]
      if (fresh) { s = fresh.s; retrySentences.splice(retrySentences.indexOf(fresh), 1) }
    }
    if (!s) {
      const open = scope.sentences.filter((x) => supports(c, type, x, round))
      // Early lessons have few usable sentences, so one may appear twice, never twice in the same type.
      const fresh = open.filter((x) => !usedPairs.has(x.sentence_id) && !usedPairs.has(`${x.sentence_id}${type}`))
      const second = open.filter((x) => !usedPairs.has(`${x.sentence_id}${type}`))
      s = leastSeen(fresh.length ? fresh : second.length ? second : open, (x) => x.sentence_id, counts, rng)[0]
    }
    if (!s) {
      // Crash fix (playthrough audit, 2026-11-12): no sentence in scope fits this type, as for a learner who hasn't met
      // the words this round expects (a topic pack, a Dev jump). Never a blank lesson: the easiest type a sentence in
      // scope supports, else any of the circle's sentences; a slot nothing fits is left out.
      const pool = scope.sentences.length ? scope.sentences : c.sentences
      for (const alt of ['QT03', 'QT06', 'QT04']) {
        const fit = pool.filter((x) => supports(c, alt, x, round))
        if (fit.length) { type = alt; s = leastSeen(fit, (x) => x.sentence_id, counts, rng)[0]; break }
      }
      if (!s) continue
    }
    usedPairs.add(s.sentence_id)
    usedPairs.add(`${s.sentence_id}${type}`)
    counts[s.sentence_id] = (counts[s.sentence_id] ?? 0) + 1
    assigned[i] = makeQuestion(c, type, s, round, rng, last, opts)
  }

  // R07
  if (!retry && carry?.sentence_id && BUILT_TYPES.has(carry.type) && inRounds(c, carry.type, round)
    && !(settings.cantListen && (AUDIO_TYPES.has(carry.type)))) {
    const s = c.sentenceById.get(carry.sentence_id)
    if (s && supports(c, carry.type, s, round)) {
      let at = assigned.findIndex((q) => q.type === carry.type && q.sentence_id !== s.sentence_id)
      if (at < 0) at = assigned.findLastIndex((q) => q.type !== 'QT01')
      if (at >= 0) assigned[at] = makeQuestion(c, carry.type, s, round, rng, last, opts)
    }
  }

  slotList.forEach((slot, i) => {
    if (assigned[i] && slot.from !== assigned[i].type && (assigned[i].type === slot.type || slot.type === 'QT02')) assigned[i].swapped_from = slot.from
  })

  for (let k = assigned.length - 1; k >= 0; k--) if (!assigned[k]) assigned.splice(k, 1) // slots nothing could fill
  for (const q of assigned) if (q.type === 'QT03' || q.type === 'QT06') q.listenFirst = rng() < (LISTEN_FIRST_RATE[round] ?? 1)
  // A1 Complete (2026-11-10): a circle with A1 task items (QT14 to QT17) gives one per lesson, mid-lesson.
  const task = retry ? null : a1QuestionFor(c, unit_id, round, { seen: seen.sentences ?? {}, cantListen: settings.cantListen, rng })
  if (task) assigned.splice(Math.floor(assigned.length / 2), 0, task)

  return {
    id: `L${Math.floor(rng() * 1e12)}`, kind: 'lesson', unit_id, round, started_at: Date.now(),
    queue: assigned, size: assigned.length, graded: assigned.filter((q) => q.skill !== 'speaking' && !q.ungraded).length,
    index: 0, firstCorrect: 0, firstWrong: 0, misses: [],
  }
}

// How many lessons a round takes to cover every live sentence: played through several times, taking the longest,
// so the count the learner sees doesn't shift.
const lessonCounts = new WeakMap()
export function lessonsInRound(c, round) {
  if (!lessonCounts.has(c)) lessonCounts.set(c, new Map())
  const cache = lessonCounts.get(c)
  if (cache.has(round)) return cache.get(round)
  let longest = 0
  for (let seed = 1; seed <= 30; seed++) {
    let x = seed
    const rng = () => { x = (x * 1664525 + 1013904223) % 4294967296; return x / 4294967296 }
    const known = new Set(round === 1 ? [] : c.wordOrder)
    const seen = { sentences: {}, words: {} }
    let n = 0
    while (n < 40 && (Object.keys(seen.sentences).length < c.sentences.length || c.wordOrder.some((id) => ownWord(c, id) && !known.has(id)))) {
      const lesson = buildLesson(c, { round, seen, known, rng })
      for (const q of lesson.queue) {
        if (q.sentence_id) seen.sentences[q.sentence_id] = (seen.sentences[q.sentence_id] ?? 0) + 1
        for (const id of q.word_ids ?? []) { seen.words[id] = (seen.words[id] ?? 0) + 1; known.add(id) }
        for (const seg of q.segments ?? []) if (seg.word_id) known.add(seg.word_id)
      }
      n++
    }
    longest = Math.max(longest, n)
  }
  cache.set(round, longest)
  return longest
}

// ---------- Remediation: same content, a different type, one step easier where possible ----------
const EASIER = {
  QT12: ['QT08', 'QT06', 'QT07'], QT11: ['QT07', 'QT12', 'QT08'], QT09: ['QT08', 'QT12'],
  QT08: ['QT06', 'QT05', 'QT07', 'QT03', 'QT12'], QT07: ['QT04', 'QT08', 'QT05', 'QT03', 'QT12'],
  QT06: ['QT03', 'QT05', 'QT08', 'QT07'], QT05: ['QT03', 'QT06', 'QT08'], QT04: ['QT03', 'QT07'], QT03: ['QT04', 'QT06', 'QT05'],
}

export function simplestSentenceWith(c, wordId, known) {
  const list = c.sentences.filter((s) => {
    const ids = wordIds(c, s)
    return ids.includes(wordId) && ids.every((id) => id === wordId || known.has(id))
  })
  return list.sort((a, b) => wordIds(c, a).length - wordIds(c, b).length)[0] ?? null
}

export function reaskFor(c, q, { rng = Math.random, cantListen = false, missedWord = null, known = new Set(c.wordOrder) } = {}) {
  let s
  if (q.type === 'QT01' || q.type === 'QT02' || q.type === 'QT18') s = simplestSentenceWith(c, missedWord ?? q.word_ids[0], known)
  else if (q.type === 'QT09') s = c.sentenceById.get(c.qaByQuestion.get(q.sentence_id)[0]) // QT09's content is its answer
  else s = c.sentenceById.get(q.sentence_id)
  if (!s) return null
  const options = q.type === 'QT01' || q.type === 'QT02' || q.type === 'QT18' ? ['QT03', 'QT06'] : EASIER[q.type] ?? ['QT03']
  // R06: the same round's types or one round easier.
  const allowed = new Set([q.round, q.round - 1].filter((r) => r >= 1).flatMap((r) => effectiveMix(c, r, { cantListen }).map((m) => m.type)))
  const usable = (t) => allowed.has(t) && inRounds(c, t, q.round) && !(cantListen && AUDIO_TYPES.has(t)) && supports(c, t, s, q.round)
  // With Can't listen on in round 1 no other type is open, so the same type returns with new choices.
  const type = options.find(usable) ?? (!['QT01', 'QT02', 'QT18'].includes(q.type) && usable(q.type) ? q.type : null)
  if (!type) return null
  return { ...makeQuestion(c, type, s, q.round, rng, null, { cantListen }), reask: true }
}

// ---------- Review ----------
// Items already correct today go last: only a new day moves them toward leaving the bank (R09).
export function buildReview(c, bank, { round = 1, settings = {}, rng = Math.random, today = '' } = {}) {
  const creditLeft = (e) => ((e.correct_days ?? []).includes(today) ? 1 : 0)
  const entries = [...bank].sort((a, b) => creditLeft(a) - creditLeft(b) || (a.correct_days?.length ?? 0) - (b.correct_days?.length ?? 0) || String(a.added_at).localeCompare(String(b.added_at))).slice(0, LESSON_SIZE)
  const queue = entries.flatMap((e) => {
    const s = c.sentenceById.get(e.sentence_id)
    if (!s) return []
    let type = BUILT_TYPES.has(e.type_id) && e.type_id !== 'QT01' ? e.type_id : 'QT03'
    if (settings.cantListen) type = swapRule(c, 'cant_listen_now', type, round)?.type ?? (AUDIO_TYPES.has(type) ? 'QT03' : type)
    if (!supports(c, type, s, round)) type = 'QT03'
    return [makeQuestion(c, type, s, round, rng, null, { cantListen: settings.cantListen })]
  })
  return { id: `R${Math.floor(rng() * 1e12)}`, kind: 'review', round, started_at: Date.now(), queue: shuffle(queue, rng), size: queue.length, graded: queue.length, index: 0, firstCorrect: 0, firstWrong: 0, misses: [] }
}

// ---------- Short sessions outside the tree: practice weak skills, an "I can" check, the placement check ----------
// items: [{ sentence_id, type, round, unit_id }]. Nothing here moves tree progress or the score.
export function buildSession(c, kind, items, { settings = {}, rng = Math.random, ...extra } = {}) {
  const queue = items.flatMap((it) => {
    // An A1 task item (the mock DELF A1, finalcheck.js): its own question, read instead when listening is off.
    if (it.a1) return [{ ...makeA1Question(it.type, it.a1, it.round, { cantListen: settings.cantListen, rng }), unit_id: it.unit_id, ...(it.part ? { part: it.part } : {}) }]
    // A speaking prompt with no sentence (the Goethe round's spelled name and number): said from memory, never graded,
    // the model shown after Done (Speak's V1302).
    if (it.prompt) {
      const p = it.prompt
      return [{ qid: `QT13-${p.id}-${Math.floor(rng() * 1e9)}`, type: 'QT13', variant: 'V1302', round: it.round, skill: 'speaking', speaking: true, native: false,
        prompt: p.kind, item_id: p.id, english: p.english, french: p.model, shown: p.model, segments: [{ text: p.model }], audio: { french: p.model }, unit_id: it.unit_id, ...(it.part ? { part: it.part } : {}) }]
    }
    const s = c.sentenceById.get(it.sentence_id)
    if (!s) return []
    let type = it.type
    if (settings.cantListen && AUDIO_TYPES.has(type)) type = 'QT03'
    if (!supports(c, type, s, it.round)) type = 'QT03'
    return [{ ...makeQuestion(c, type, s, it.round, rng, null, { cantListen: settings.cantListen }), unit_id: it.unit_id, ...(it.part ? { part: it.part } : {}), ...(it.covers ? { probe: it.probe, covers: it.covers } : {}) }]
  })
  return {
    id: `${kind[0].toUpperCase()}${Math.floor(rng() * 1e12)}`, kind, started_at: Date.now(), ...extra,
    queue, size: queue.length, graded: queue.filter((q) => !q.speaking && !q.ungraded).length, index: 0, firstCorrect: 0, firstWrong: 0, misses: [],
  }
}

// The type a sentence is practised in, by how far its unit has come: recognition early, recall later.
export const practiceType = (reached) => (reached >= 4 ? 'QT12' : reached >= 2 ? 'QT08' : 'QT03')

// An "I can" check: three of the unit's sentences in the statement's skill (learning-methods 17).
const CHECK_TYPE = { listening: ['QT04', 2], reading: ['QT03', 2], writing: ['QT12', 4], speaking: ['QT13', 5] }
export function checkItems(c, skill, rng = Math.random) {
  const [type, round] = CHECK_TYPE[skill]
  const pool = c.sentences.filter((s) => s.unit_id === c.unit_id && supports(c, type, s, round))
  return shuffle(pool, rng).slice(0, 3).map((s) => ({ sentence_id: s.sentence_id, type, round, unit_id: c.unit_id }))
}

// Placement: three questions per unit, in tree order (meaning, listening, typed translation).
// Placement, adaptive (Dan, 2026-11-15; under 3 minutes): it moves forward through the circles in order, probing
// about PLACEMENT_PROBES evenly spaced ones with two questions each (the meaning, then a typed translation), and stops
// at the first probe not answered fully right (App cuts the queue there). Each probe item carries `covers`: every
// circle up to and including the probed one, which are marked passed when the probe is. About 18 questions at most.
export const PLACEMENT_PROBES = 9
export function placementItems(unitContents, rng = Math.random, probes = PLACEMENT_PROBES) {
  const usable = unitContents.filter((c) => c.sentences.some((s) => s.unit_id === c.unit_id))
  if (!usable.length) return []
  const step = Math.max(1, Math.ceil(usable.length / probes))
  const at = []
  for (let i = step - 1; i < usable.length; i += step) at.push(i)
  if (at.at(-1) !== usable.length - 1) at.push(usable.length - 1)
  return at.slice(-probes).flatMap((i, probe) => {
    const c = usable[i]
    const own = shuffle(c.sentences.filter((s) => s.unit_id === c.unit_id), rng)
    const covers = usable.slice(0, i + 1).map((x) => x.unit_id)
    return [['QT03', 2], ['QT12', 4]].map(([type, round], k) => own[k] && ({ sentence_id: own[k].sentence_id, type, round, unit_id: c.unit_id, probe, covers })).filter(Boolean)
  })
}

// ---------- Can't listen now / Can't speak now, tapped inside a lesson ----------
// Old Duolingo's way: the question on screen and every later one that needs the ear (or the voice) switch to the
// type the cant_swaps rows name for that round, on the same sentence. Answers already given stay as they were.
// The current question is rebuilt even when its type stays (a Listen first one shows its French again).
export function swapRemaining(c, session, { cantListen = false, cantSpeak = false }, rng = Math.random) {
  const queue = session.queue.map((q, i) => {
    // A number heard (QT17) is read instead, the same question otherwise.
    if (i >= session.index && q.type === 'QT17' && cantListen) return { ...q, readInstead: true, skill: 'reading' }
    if (i < session.index || !q.sentence_id) return q
    let type = q.type
    if (cantSpeak && q.speaking) type = swapRule(c, 'cant_speak_now', type, q.round)?.type ?? 'QT08'
    if (cantListen && AUDIO_TYPES.has(type)) type = swapRule(c, 'cant_listen_now', type, q.round)?.type ?? 'QT03'
    if (type === q.type && i !== session.index) return q
    const s = c.sentenceById.get(q.sentence_id)
    if (!s) return q
    if (!supports(c, type, s, q.round)) type = 'QT03'
    const swapped = { ...makeQuestion(c, type, s, q.round, rng, null, { cantListen }), swapped_from: q.swapped_from ?? (type !== q.type ? q.type : undefined) }
    if (q.unit_id) swapped.unit_id = q.unit_id
    if (q.reask) swapped.reask = true
    return swapped
  })
  return { ...session, queue, graded: queue.slice(0, session.size).filter((q) => !q.speaking).length }
}

// ---------- Catch-Up (A1 Complete 9) ----------
// A slot in the tree that fills itself for each learner, over the circles above it (units): first the sentences they
// got wrong (the review bank), then the words they missed, then the words they've seen only once or twice
// (exposure: word_id → times shown). No five-round climb: each item comes at the round its circle last reached
// (reachedOf). Up to ten items; an empty list means there's nothing to catch up on yet.
const CATCHUP_SENTENCE_TYPES = new Set(['QT03', 'QT04', 'QT05', 'QT06', 'QT07', 'QT08', 'QT11', 'QT12'])
// cleared ('s:<id>' / 'w:<id>', Dan 2026-11-14): items answered right in a Brush-Up, left out until missed again.
export function catchUpItems(c, { units, bank = [], wordMisses = {}, exposure = {}, met = new Set(), reachedOf = () => 1, limit = LESSON_SIZE, cleared = {} }) {
  const roundOfUnit = (u) => Math.min(5, Math.max(1, reachedOf(u) || 1))
  const sentences = bank.map((e) => ({ e, s: c.sentenceById.get(e.sentence_id) })).filter((x) => x.s && units.has(x.s.unit_id) && !cleared[`s:${x.s.sentence_id}`])
    .map((x) => ({ kind: 'sentence', sentence_id: x.s.sentence_id, unit_id: x.s.unit_id, type: x.e.type_id, round: roundOfUnit(x.s.unit_id) }))
  const inScope = (w) => w && units.has(w.first_unit) && met.has(w.word_id) && w.hint && !cleared[`w:${w.word_id}`]
  const missed = Object.keys(wordMisses).map((id) => c.wordById.get(id)).filter(inScope)
  const missedIds = new Set(missed.map((w) => w.word_id))
  const thin = c.words.filter((w) => inScope(w) && !missedIds.has(w.word_id) && (exposure[w.word_id] ?? 0) >= 1 && (exposure[w.word_id] ?? 0) <= 2)
    .sort((a, b) => (exposure[a.word_id] ?? 0) - (exposure[b.word_id] ?? 0))
  const words = [...missed, ...thin].map((w) => ({ kind: 'word', word_id: w.word_id, unit_id: w.first_unit, round: roundOfUnit(w.first_unit), missed: missedIds.has(w.word_id) }))
  // Mistakes first, but leave room for words: at most half the session is sentences while words are waiting.
  const first = sentences.slice(0, words.length ? Math.ceil(limit / 2) : limit)
  const ws = words.slice(0, limit - first.length)
  return [...first, ...ws, ...sentences.slice(first.length, first.length + limit - first.length - ws.length)]
}

export function buildCatchUp(c, items, { settings = {}, rng = Math.random, slot_id = '' } = {}) {
  const queue = []
  const pickType = (s, round, before) => {
    const open = effectiveMix(c, round, settings).map((m) => m.type).filter((t) => CATCHUP_SENTENCE_TYPES.has(t) && supports(c, t, s, round))
    return open.includes(before) ? before : open.length ? pick(open, rng) : 'QT03'
  }
  // Round-1 words come back as one match-pairs board (2 to 5 words); later words are typed (QT18).
  const firstRound = items.filter((x) => x.kind === 'word' && x.round < 2).map((x) => c.wordById.get(x.word_id))
  for (const it of items) {
    if (it.kind === 'sentence') {
      const s = c.sentenceById.get(it.sentence_id)
      queue.push({ ...makeQuestion(c, pickType(s, it.round, it.type), s, it.round, rng, null, { cantListen: settings.cantListen }), unit_id: it.unit_id })
    } else if (it.round >= 2) queue.push({ ...makeTypeWord(c, c.wordById.get(it.word_id), it.round, rng), unit_id: it.unit_id })
  }
  if (firstRound.length >= 2) queue.splice(Math.min(1, queue.length), 0, makeMatchPairs(c, firstRound.slice(0, 5), 1, rng))
  else if (firstRound.length === 1) {
    const s = simplestSentenceWith(c, firstRound[0].word_id, new Set(c.words.map((w) => w.word_id)))
    if (s) queue.push({ ...makeQuestion(c, 'QT03', s, 1, rng, null, { cantListen: settings.cantListen }), catchup_word: firstRound[0].word_id })
  }
  return {
    id: `K${Math.floor(rng() * 1e12)}`, kind: 'catchup', slot_id, started_at: Date.now(),
    queue, size: queue.length, graded: queue.filter((q) => q.skill !== 'speaking').length, index: 0, firstCorrect: 0, firstWrong: 0, misses: [],
  }
}
