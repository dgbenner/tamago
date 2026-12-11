// Politeness words move (Dan, 2026-12-11; every course, both directions). A please-word can sit in more than one place
// in real speech, so an accepted answer that has one is also accepted with it moved, by each language's rule:
//   English please, French s'il vous plaît / s'il te plaît, Spanish and Portuguese por favor, Italian per favore /
//   per piacere, Dutch alstublieft / alsjeblieft, Polish proszę: at the start or the end;
//   German bitte: at the start, the end, or right after the verb (or the verb and its pronouns: Wiederholen Sie bitte);
//   Swedish tack: at the end; snälla: at the start;
//   Danish tak: at the end; venligst: right after the verb (and its pronouns).
// A thank-you is a sentence of its own: in a two-sentence answer it may come first or last.
// Commas and capitals follow the new place (the checker ignores punctuation; capitals follow the words, below).
// Nothing here ever swaps a word for another, so no mixed formal and informal answer can become right (rule 3);
// registerNote explains the mix when a learner writes one.
//
// Guards, so only the polite use moves: the English of the line must say "please" (Dutch alsjeblieft is also "here you
// are", Polish proszę "you're welcome", German bitte "there you are", Swedish and Danish tak/tack "thanks"); no quoted
// dialogue; never a bare yes or no ("Yes, please" stays); never "say please"; Polish proszę only as an interjection
// (set off by a comma, or at the end), never the verb (proszę o kawę, proszę pana, proszę + infinitive).

const ESC = (x) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
const L = '\\p{L}\\p{M}'
const word = (w) => new RegExp(`(?<![${L}'’])${w}(?![${L}'’])`, 'iu')

// Each please-word: where it may go, and its register (formal, informal) where the language marks it.
const PLEASE = {
  en: [{ w: 'please', at: ['start', 'end'] }],
  fr: [{ w: "s'il vous plaît", at: ['start', 'end'], reg: 'formal' }, { w: "s'il te plaît", at: ['start', 'end'], reg: 'informal' }],
  es: [{ w: 'por favor', at: ['start', 'end'] }],
  pt: [{ w: 'por favor', at: ['start', 'end'] }],
  it: [{ w: 'per favore', at: ['start', 'end'] }, { w: 'per piacere', at: ['start', 'end'] }],
  nl: [{ w: 'alstublieft', at: ['start', 'end'], reg: 'formal' }, { w: 'alsjeblieft', at: ['start', 'end'], reg: 'informal' }],
  pl: [{ w: 'proszę', at: ['start', 'end'] }],
  de: [{ w: 'bitte', at: ['start', 'end', 'verb'] }],
  sv: [{ w: 'tack', at: ['end'] }, { w: 'snälla', at: ['start'] }],
  da: [{ w: 'tak', at: ['end'] }, { w: 'venligst', at: ['verb'] }],
}
PLEASE.no = [] // Norwegian is parked

// A sentence that is only a thank-you.
const THANKS = {
  en: /^(thank you|thanks)( (very|so) much| a lot)?$/,
  fr: /^merci( beaucoup| bien)?$/,
  es: /^(muchas )?gracias$/,
  pt: /^(muito )?obrigad[oa]( mesmo)?$/,
  it: /^grazie( mille| tante)?$/,
  de: /^(danke( schön| sehr)?|vielen dank)$/,
  nl: /^(dank (je|u)( wel)?|bedankt)$/,
  pl: /^(dziękuję( bardzo)?|dzięki)$/,
  sv: /^tack( så mycket)?$/,
  da: /^(tak|mange tak|tusind tak)$/,
}

// A reply to a thank-you: two speakers in one line ("Thanks a lot! You're welcome."), which never swap.
const WELCOME = {
  en: /^((you're|you are) (very )?welcome|no problem|not at all|don't mention it|my pleasure)$/,
  fr: /^(de rien|je vous en prie|je t'en prie|avec plaisir|il n'y a pas de quoi)$/,
  es: /^(de nada|no hay de qué|con gusto)$/, pt: /^(de nada|por nada|não há de quê)$/, it: /^(prego|di niente|figurati|si figuri)$/,
  de: /^(gern geschehen|gerne|bitte( schön| sehr)?|keine ursache|nichts zu danken)$/, nl: /^(graag gedaan|geen dank|alsjeblieft|alstublieft)$/,
  pl: /^(nie ma za co|proszę( bardzo)?)$/, sv: /^(varsågod|ingen orsak|det var så lite)$/, da: /^(ingen årsag|selv tak|velbekomme)$/,
}
// Pronouns that travel with the verb, for "right after the verb": German Sie/du/ihr and object pronouns, Danish objects.
const VERB_PRONOUNS = {
  de: new Set(['sie', 'du', 'ihr', 'mir', 'mich', 'uns', 'ihnen', 'dir', 'dich', 'euch', 'ihm', 'es']),
  da: new Set(['mig', 'dig', 'os', 'ham', 'hende', 'dem', 'jer', 'det']),
}
const SUBJECTS = { de: new Set(['ich', 'du', 'er', 'sie', 'es', 'wir', 'ihr', 'man']) }
// A bare yes or no before the please-word: it stays where it is.
const YES_NO = /^(yes|no|oui|non|sí|si|no|sim|não|sì|ja|nein|nee|tak|nie|nej|jo|okay|ok)$/iu

const clean = (t) => String(t).toLowerCase().normalize('NFC').replace(/[’ʼ]/g, "'").replace(/[^\p{L}\p{M}\p{N}' ]+/gu, ' ').replace(/\s+/g, ' ').trim()

// Sentences of a text, each with its own end mark.
const sentencesOf = (t) => (String(t).match(/[^.!?。]+[.!?]*/g) ?? []).map((x) => x.trim()).filter(Boolean)

// One sentence with its please-word moved to every other allowed place.
function moveIn(sentence, course, { keepsCapital, isVerb }) {
  const out = []
  const end = sentence.match(/[.!?]+$/)?.[0] ?? ''
  const fr = course === 'fr'
  const body0 = sentence.slice(0, sentence.length - end.length).replace(/\s+$/, '')
  for (const p of PLEASE[course] ?? []) {
    const re = word(ESC(p.w))
    const m = body0.match(re)
    if (!m) continue
    if ((body0.match(new RegExp(re.source, 'giu')) ?? []).length > 1) continue
    const found = m[0]
    // What's left, without the please-word and its commas.
    const rest = (body0.slice(0, m.index) + ' ' + body0.slice(m.index + found.length)).replace(/\s*,\s*,\s*/g, ', ').replace(/^[\s,]+|[\s,]+$/g, '').replace(/\s+,/g, ',').replace(/\s+/g, ' ').trim()
    if (!rest) continue
    const restWords = rest.split(' ')
    if (restWords.length === 1 && YES_NO.test(rest.replace(/[^\p{L}]/gu, ''))) continue
    if (YES_NO.test(restWords[0].replace(/[^\p{L}]/gu, '')) && restWords.length <= 2) continue
    if (course === 'pl') {
      // Proszę the interjection only: set off by a comma, or last; never before o, pana, pani, państwa or an infinitive.
      const after = body0.slice(m.index + found.length)
      const comma = /^\s*,/.test(after) || /,\s*$/.test(body0.slice(0, m.index))
      if (!(comma || !after.trim())) continue
      if (/^\s*(o|pana|pani|państwa|panu|pań)\b/iu.test(after)) continue
    }
    const first = restWords[0]
    const lower = (t) => (keepsCapital(t) ? t : t.charAt(0).toLowerCase() + t.slice(1))
    const upper = (t) => t.charAt(0).toUpperCase() + t.slice(1)
    const wasFirst = m.index === 0
    // The rest as it would read after something else ("please repeat"), and on its own at the start.
    const restMid = wasFirst ? rest : rest
    const restLead = upper(restMid)
    const restAfter = wasFirst ? restMid : lower(first) + rest.slice(first.length)
    const pw = p.w
    const gap = fr && /[!?]/.test(end) ? ' ' : ''
    const finish = (t) => `${t}${gap}${end.trim()}`
    for (const at of p.at) {
      if (at === 'start') out.push(finish(`${upper(pw)}${course === 'en' || course === 'de' || course === 'sv' ? '' : ','} ${restAfter}`))
      if (at === 'end') out.push(finish(`${restLead}, ${pw}`))
      if (at === 'verb') {
        // Right after the verb, or after the verb and the pronouns that go with it (Wiederholen Sie bitte, Hjælp mig venligst).
        const ws = restLead.replace(/,/g, '').split(' ')
        if (!isVerb(ws[0])) continue
        // Never between the verb and its own subject (Wiederholen bitte Sie); Danish keeps its object pronouns before
        // venligst (Hjælp mig venligst), German may take bitte before or after them (Helfen Sie bitte mir, Helfen Sie mir bitte).
        let k = 1
        if (SUBJECTS[course]?.has(ws[1]?.toLowerCase())) k = 2
        const spots = course === 'da' ? [] : [k]
        while (k < ws.length && VERB_PRONOUNS[course]?.has(ws[k].toLowerCase())) k++
        spots.push(k)
        for (const s of new Set(spots)) if (s < ws.length) out.push(finish([...ws.slice(0, s), pw, ...ws.slice(s)].join(' ')))
      }
    }
  }
  return out
}

// Every other form of an accepted text: the please-word moved, the thank-you sentence in the other place, and both.
// english: the English of the line (the guard). course: 'en' for an English answer, else the course id.
export function politeForms(text, course, { english = '', keepsCapital = () => false, isVerb = () => false } = {}) {
  if (!text || /["“”„«»]/.test(text)) return []
  const opts = { keepsCapital, isVerb }
  const sentences = sentencesOf(text)
  const out = new Set()
  const pleaseOk = /\bplease\b/i.test(english) && !/\bsay ['‘"]?please\b/i.test(english) && !/\b(as|if|whatever|whoever) you please\b/i.test(english)
  // Orders: as written, and with a thank-you sentence moved to the other end.
  const orders = [sentences]
  const isThanks = (s) => THANKS[course]?.test(clean(s))
  const isWelcome = (s) => WELCOME[course]?.test(clean(s))
  if (sentences.length === 2 && isThanks(sentences[0]) !== isThanks(sentences[1]) && !sentences.some(isWelcome)) orders.push([sentences[1], sentences[0]])
  for (const order of orders) {
    if (order !== sentences) out.add(order.join(' '))
    if (!pleaseOk) continue
    order.forEach((s, i) => {
      if (course === 'en' && /\b(to|will|wanna) please\b/i.test(s)) return
      for (const v of moveIn(s, course, opts)) out.add(order.map((x, j) => (j === i ? v : x)).join(' '))
    })
  }
  out.delete(text)
  return [...out].filter((v) => clean(v) !== clean(text))
}

// Accepted answers with every polite form added (no duplicates in other punctuation or capitals).
export function withPoliteForms(accepted, course, opts = {}) {
  const seen = new Set(accepted.map(clean))
  const out = [...accepted]
  for (const a of accepted) for (const v of politeForms(a, course, opts)) {
    if (!seen.has(clean(v))) { seen.add(clean(v)); out.push(v) }
  }
  return out
}

// ---------- Register (formal and informal) ----------

// Words that mark the register, per course, as [formal, informal] pairs a learner can mix up. The first of each pair is
// formal. Please-words first, then pronouns.
const REGISTER_PAIRS = {
  fr: [["s'il vous plaît", "s'il te plaît"]],
  nl: [['alstublieft', 'alsjeblieft'], ['u', 'je']],
  de: [['Sie', 'du']],
  es: [['usted', 'tú']],
  it: [['Lei', 'tu']],
  pl: [['pan', 'ty'], ['pani', 'ty']],
}
// Every word of a register, for the chip bank (rule 5).
const REGISTER_WORDS = {
  fr: { formal: ["s'il vous plaît", 'vous'], informal: ["s'il te plaît", 'tu', 'te', 'toi', "t'"] },
  nl: { formal: ['alstublieft', 'u', 'uw'], informal: ['alsjeblieft', 'je', 'jij', 'jou', 'jouw'] },
}
export const registerOfPlease = (form, course) => (PLEASE[course] ?? []).find((p) => clean(p.w) === clean(form))?.reg ?? null
// The registers a set of chips speaks in: a pronoun or please-word of either register in them.
export function registersIn(forms, course) {
  const words = REGISTER_WORDS[course]
  if (!words) return new Set()
  const have = new Set(forms.map(clean))
  return new Set(['formal', 'informal'].filter((r) => words[r].some((w) => have.has(clean(w)))))
}

// An answer that is wrong only because it mixes formal and informal: swapping one register word for its partner makes
// it right. matches(text) says whether a text is accepted. Returns the line to show ("Répétez is formal, so it takes
// s'il vous plaît.") or null.
export function registerNote(given, course, matches) {
  for (const [formal, informal] of REGISTER_PAIRS[course] ?? []) {
    for (const [from, to, reg] of [[informal, formal, 'formal'], [formal, informal, 'informal']]) {
      const re = new RegExp(word(ESC(from)).source, 'giu')
      if (!re.test(given)) continue
      const fixed = given.replace(re, (w) => (w[0] === w[0].toUpperCase() && w[0] !== w[0].toLowerCase() && to !== 'Sie' && to !== 'Lei' ? to.charAt(0).toUpperCase() + to.slice(1) : to))
      const ok = matches(fixed)
      if (!ok) continue
      // The word that sets the register: the first word of the right answer that isn't a register word itself.
      const reserved = new Set((REGISTER_PAIRS[course] ?? []).flat().map(clean))
      const plain = String(ok).replace(new RegExp(`(?<![${L}'’])(${[...(REGISTER_PAIRS[course] ?? []).flat()].sort((a, b) => b.length - a.length).map(ESC).join('|')})(?![${L}'’])`, 'giu'), ' ')
      const cue = (plain.match(new RegExp(`[${L}][${L}'’-]*`, 'gu')) ?? []).find((w) => !reserved.has(clean(w)))
      if (!cue) return null
      return `${cue.charAt(0).toUpperCase() + cue.slice(1)} is ${reg}, so it takes ${to}.`
    }
  }
  return null
}
