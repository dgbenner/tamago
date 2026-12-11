// Politeness words move (Dan, 2026-12-11; src/lib/polite.js): a please-word is accepted in each place its language
// allows and refused elsewhere; a thank-you sentence may come first or last; a mixed formal and informal answer stays
// wrong and says why; and chip banks offer the please-word that matches the verb.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { checkTyped } from '../src/lib/check.js'
import { politeForms, withPoliteForms, registerOfPlease, registersIn } from '../src/lib/polite.js'
import { contentForUnit, makeQuestion } from '../src/lib/lesson.js'

const verbs = (...v) => (w) => v.includes(String(w).toLowerCase())
// The course's other please-words count as words it teaches, as they do in the app (the typo guard: alsjeblieft is never a
// slip for alstublieft).
const VOCAB = new Set(["s'il", 'vous', 'te', 'plaît', 'alstublieft', 'alsjeblieft', 'u', 'je', 'sie', 'du', 'usted', 'tú', 'lei', 'tu', 'pan', 'ty'])
const ok = (given, accepted, course, opts = {}) => checkTyped(given, withPoliteForms(accepted, course, opts), { lang: course === 'en' ? 'en' : 'fr', course: course === 'en' ? null : course, vocabulary: VOCAB })

// [course, accepted answer, its English, accepted forms, refused forms, options]
const CASES = [
  ['en', 'Please repeat more slowly.', 'Please repeat more slowly.', ['Repeat more slowly, please', 'please repeat more slowly'], ['Repeat please more slowly']],
  ['fr', "Répétez plus lentement, s'il vous plaît.", 'Please repeat more slowly.', ["S'il vous plaît, répétez plus lentement", "s'il vous plait repetez plus lentement"], ["Répétez s'il vous plaît plus lentement"]],
  ['es', 'Habla más despacio, por favor.', 'Please speak more slowly.', ['Por favor, habla más despacio', 'por favor habla mas despacio'], ['Habla por favor más despacio']],
  ['pt', 'Fale mais devagar, por favor.', 'Please speak more slowly.', ['Por favor, fale mais devagar'], ['Fale por favor mais devagar']],
  ['it', 'Per favore, parli più lentamente.', 'Please speak more slowly.', ['Parli più lentamente, per favore'], ['Parli per favore più lentamente']],
  ['nl', 'Spreek langzamer, alsjeblieft.', 'Please speak more slowly.', ['Alsjeblieft, spreek langzamer'], []],
  ['pl', 'Proszę, mów wolniej.', 'Please speak more slowly.', ['Mów wolniej, proszę'], ['Mów proszę wolniej']],
  ['de', 'Wiederholen Sie das, bitte.', 'Please repeat that.', ['Bitte wiederholen Sie das', 'Wiederholen Sie bitte das'], ['Wiederholen bitte Sie das', 'Wiederholen Sie das bitte noch']],
  ['de', 'Sprich bitte langsamer.', 'Please speak more slowly.', ['Bitte sprich langsamer', 'Sprich langsamer, bitte'], ['Sprich langsamer bitte bitte']],
  ['sv', 'Fisk, tack.', 'Fish, please.', [], ['Tack, fisk']],
  ['sv', 'Snälla, hjälp mig.', 'Please help me.', [], ['Hjälp mig, snälla']],
  ['da', 'Hjælp mig venligst.', 'Please help me.', [], ['Venligst hjælp mig', 'Hjælp venligst mig']],
]
const OPTS = { de: { isVerb: verbs('wiederholen', 'sprich') }, da: { isVerb: verbs('hjælp') } }

for (const [course, answer, english, yes, no] of CASES) {
  test(`${course}: "${answer}" takes its please-word where the language allows, nowhere else`, () => {
    const opts = { english, ...(OPTS[course] ?? {}) }
    for (const g of yes) assert.equal(ok(g, [answer], course, opts).correct, true, `${g} should be accepted`)
    for (const g of no) assert.equal(ok(g, [answer], course, opts).correct, false, `${g} should be refused`)
  })
}

test('the user-testing cases', () => {
  const t = {}
  for (const f of readdirSync('src/content')) t[f.replace('.json', '')] = JSON.parse(readFileSync(`src/content/${f}`))
  const s = (french) => t.sentences.find((x) => x.french === french && String(x.status).startsWith('live'))
  const q = (type, sentence) => makeQuestion(contentForUnit(t, sentence.unit_id), type, sentence, 3, () => 0.3, null)
  const a = q('QT06', s("Répétez plus lentement, s'il vous plaît."))
  assert.equal(checkTyped('Repeat more slowly, please', a.accepted, { lang: 'en' }).correct, true)
  const b = q('QT06', s("Parle plus lentement, s'il te plaît."))
  assert.equal(checkTyped('Speak more slowly, please', b.accepted, { lang: 'en' }).correct, true)
  const c = q('QT12', s("Répétez, s'il vous plaît."))
  assert.equal(c.english, 'Please repeat.')
  const r = checkTyped("Répétez, s'il te plaît", c.accepted, { lang: 'fr', course: c.course })
  assert.equal(r.correct, false)
  assert.equal(r.register, "Répétez is formal, so it takes s'il vous plaît.")
})

test('a thank-you sentence may come first or last, in every course', () => {
  const pairs = {
    en: ['Repeat, please. Thank you.', 'Thank you. Repeat, please.'], fr: ["Répétez, s'il vous plaît. Merci.", "Merci. Répétez, s'il vous plaît."],
    es: ['Repite, por favor. Gracias.', 'Gracias. Repite, por favor.'], pt: ['Repita, por favor. Obrigado.', 'Obrigado. Repita, por favor.'],
    it: ['Ripeti, per favore. Grazie.', 'Grazie. Ripeti, per favore.'], de: ['Wiederhole bitte. Danke.', 'Danke. Wiederhole bitte.'],
    nl: ['Herhaal, alsjeblieft. Dank je.', 'Dank je. Herhaal, alsjeblieft.'], pl: ['Powtórz, proszę. Dziękuję.', 'Dziękuję. Powtórz, proszę.'],
    sv: ['Upprepa, tack. Tack så mycket.', 'Tack så mycket. Upprepa, tack.'], da: ['Gentag venligst. Mange tak.', 'Mange tak. Gentag venligst.'],
  }
  for (const [course, [a, b]] of Object.entries(pairs)) {
    assert.equal(ok(b, [a], course, { english: 'Please repeat. Thank you.' }).correct, true, `${course}: ${b}`)
    assert.equal(ok(a, [b], course, { english: 'Thank you. Please repeat.' }).correct, true, `${course}: ${a}`)
  }
  // Two speakers never swap.
  assert.deepEqual(politeForms("Thanks a lot! You're welcome.", 'en', { english: "Thanks a lot! You're welcome." }), [])
})

test('a mixed formal and informal answer stays wrong and says why', () => {
  const MIXED = [
    ['fr', "Répétez, s'il vous plaît.", "Répétez, s'il te plaît", "Répétez is formal, so it takes s'il vous plaît."],
    ['fr', "Répète, s'il te plaît.", "Répète, s'il vous plaît", "Répète is informal, so it takes s'il te plaît."],
    ['nl', 'Kunt u dat herhalen, alstublieft?', 'Kunt u dat herhalen, alsjeblieft?', 'Kunt is formal, so it takes alstublieft.'],
    ['nl', 'Kun je dat herhalen, alsjeblieft?', 'Kun je dat herhalen, alstublieft?', 'Kun is informal, so it takes alsjeblieft.'],
    ['de', 'Wiederholen Sie bitte.', 'Wiederholen du bitte', 'Wiederholen is formal, so it takes Sie.'],
    ['es', 'Repita usted, por favor.', 'Repita tú, por favor', 'Repita is formal, so it takes usted.'],
    ['it', 'Ripeta Lei, per favore.', 'Ripeta tu, per favore', 'Ripeta is formal, so it takes Lei.'],
    ['pl', 'Czy pan może powtórzyć?', 'Czy ty może powtórzyć?', 'Czy is formal, so it takes pan.'],
  ]
  for (const [course, answer, given, note] of MIXED) {
    const r = ok(given, [answer], course, { english: 'Please repeat.' })
    assert.equal(r.correct, false, `${course}: ${given}`)
    assert.equal(r.register, note, `${course}: ${given}`)
  }
  // A plain miss gets no register line.
  assert.equal(ok('Merci', ["Répétez, s'il vous plaît."], 'fr', { english: 'Please repeat.' }).register, undefined)
})

test('moving a please-word never makes a mixed answer right', () => {
  for (const [course, answer, english] of [['fr', "Répétez, s'il vous plaît.", 'Please repeat.'], ['nl', 'Herhaal, alstublieft.', 'Please repeat.']]) {
    const forms = withPoliteForms([answer], course, { english })
    const other = course === 'fr' ? /s'il te plaît/i : /alsjeblieft/i
    assert.ok(!forms.some((f) => other.test(f)), `${course}: ${forms.join(' | ')}`)
  }
})

// Chip banks, every course: a question whose sentence has a please-word offers that please-word; a please-word of
// the other register is offered only where a word of that register is in the sentence too.
const COURSES = ['fr', 'es', 'de', 'it', 'pt', 'nl', 'pl', 'sv', 'da']
for (const id of COURSES) {
  test(`${id}: chip banks carry the matching please-word and no unmatched one`, () => {
    const dir = id === 'fr' ? 'src/content' : `src/content-${id}`
    const t = {}
    for (const f of readdirSync(dir)) if (f.endsWith('.json')) t[f.replace('.json', '')] = JSON.parse(readFileSync(`${dir}/${f}`))
    const please = /s'il (vous|te) pla[iî]t|por favor|per (favore|piacere)|alst?u?blieft|alsjeblieft|proszę|\bbitte\b|\btack\b|\bsnälla\b|\btak\b|\bvenligst\b/iu
    const live = t.sentences.filter((s) => String(s.status).startsWith('live') && please.test(s.french) && /please/i.test(s.english))
    let checked = 0
    for (const s of live) {
      let c
      try { c = contentForUnit(t, s.unit_id) } catch { continue }
      if (!c.sentences.some((x) => x.sentence_id === s.sentence_id)) continue
      const rows = c.swBySentence.get(s.sentence_id) ?? []
      if (rows.length < 2) continue
      for (let k = 0; k < 4; k++) {
        let seed = k + 1
        const rng = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
        const q = makeQuestion(c, 'QT08', s, 4, rng, null)
        const own = rows.map((r) => r.surface.toLowerCase())
        for (const r of own) if (registerOfPlease(r, id)) assert.ok(q.chips.map((x) => x.toLowerCase()).includes(r), `${s.french}: ${r} missing`)
        const speaks = registersIn(own, id)
        for (const chip of q.chips.filter((x) => !own.includes(x.toLowerCase()))) {
          const reg = registerOfPlease(chip, id)
          assert.ok(!reg || speaks.has(reg), `${s.french}: unmatched ${chip}`)
        }
        checked++
      }
    }
    assert.ok(checked > 0 || !live.length, 'no question checked')
  })
}
