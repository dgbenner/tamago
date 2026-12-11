// Answer Bubble Lab (Dan, 2026-12-11; branch lab/answer-bubble, never merged). Answer the Question (QT09) looked like
// every other question, and testers translated the speaker's line instead of answering it. Three ways to make the
// back-and-forth plain, on one sample question. The page has two modes:
//   ?frame=A|B|C&theme=light|dark  one variant as a whole lesson screen, filling the window (what the device frames
//                                  load, and what to open on a real iPhone or iPad);
//   no frame                       the lab: the variants one at a time or all three, in an iPhone or iPad landscape
//                                  frame, light or dark.
// The screen copies Lesson.jsx's real markup and classes (lesson column, header, speaker bubble, reply bubble, chips,
// check row); only the variant styles are new, and they live in answer-lab.css.
import { StrictMode, useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import Button from './components/Button.jsx'
import ProgressBar from './components/ProgressBar.jsx'
import { IconChips, IconClose, IconKeyboard, IconSpeaker } from './screens/icons.jsx'
import { AVATAR_FILL, fillStyle } from './lib/person-pictures.js'
import './index.css'
import './answer-lab.css'

// The sample (French course, qa_answers S7760): the question, its listed reply, and the reply's chips with four others.
const SAMPLE = {
  question: 'Où est-ce que tu vas ?',
  english: 'Where are you going?',
  reply: ['Je', 'vais', 'au', 'restaurant.'],
  chips: ['vais', 'la', 'restaurant.', 'Je', 'suis', 'au', 'maison', 'à'],
  speaker: '/images/speakers/female-chestnut.webp',
}

const VARIANTS = {
  A: { name: 'Speech Bubble + Answer Heading', note: 'The line in a speech bubble pointing at a larger picture (twice today’s), and a large “Answer” heading above the reply.' },
  B: { name: 'Conversation', note: 'The larger picture and speech bubble, and “Answer” as a small label inside the reply bubble, so the screen reads as a back-and-forth.' },
  C: { name: 'Speaker Stage', note: 'The speaker takes the top third of the screen; “Answer” sits larger than the “Translate” heading.' },
}

const DEVICES = {
  iphone: { name: 'iPhone', w: 393, h: 852 },
  ipad: { name: 'iPad Landscape', w: 1180, h: 820 },
}

const params = new URLSearchParams(location.search)

// ---------------------------------------------------------------------------------------------------------------
// One lesson screen. Chips tap in and out as in a lesson; Check only says the lab doesn't grade.

function Avatar({ size }) {
  return (
    <span data-avatar aria-hidden="true" className={`speaker-ring flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-disc ${size}`}>
      <img src={SAMPLE.speaker} alt="" decoding="sync" className="size-full object-cover" style={fillStyle(AVATAR_FILL)} />
    </span>
  )
}

// The speaker's line: the play button and the words, as AudioHelp bare draws them after Show Words.
function Line() {
  return (
    <div className="flex items-center gap-2">
      <button type="button" aria-label="Play the question" className="-m-1 inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full"><IconSpeaker /></button>
      <p lang="fr" className="text-xl leading-snug">{SAMPLE.question}</p>
    </div>
  )
}

function Chips({ picked, setPicked, label = null, tone = '' }) {
  return (
    <>
      <div data-reply-bubble className="flex justify-end pl-12">
        <div className={`reply-bubble lab-reply relative min-w-20 max-w-full rounded-2xl rounded-br-sm border-2 px-3 py-2 ${tone}`}>
          {label}
          <div lang="fr" role="group" aria-label={`Your answer: ${picked.map((i) => SAMPLE.chips[i]).join(' ') || 'empty'}`} className="relative flex min-h-9 flex-wrap items-center justify-start gap-2">
            {picked.length === 0 && <span aria-hidden="true" className="px-1 text-lg text-muted">…</span>}
            {picked.map((i) => <button key={i} type="button" onClick={() => setPicked(picked.filter((x) => x !== i))} className="chip">{SAMPLE.chips[i]}</button>)}
          </div>
        </div>
      </div>
      <div lang="fr" role="group" aria-label="Words to choose from" className="flex flex-wrap gap-2">
        {SAMPLE.chips.map((c, i) => <button key={i} type="button" disabled={picked.includes(i)} onClick={() => setPicked([...picked, i])} className={`chip ${picked.includes(i) ? 'opacity-25' : ''}`}>{c}</button>)}
      </div>
    </>
  )
}

function CheckRow({ picked }) {
  const [said, setSaid] = useState('')
  return (
    <>
      <p role="status" className="min-h-5 text-sm text-muted">{said}</p>
      <div className="check-row action-row">
        <button type="button" aria-label="Use the keyboard" className="icon-btn border-2 border-line"><IconKeyboard /></button>
        <Button kind="main" disabled={picked.length === 0} onClick={() => setSaid('The lab doesn’t grade. A listed reply: Je vais au restaurant.')} className="flex-1">Check</Button>
      </div>
    </>
  )
}

function VariantA({ picked, setPicked }) {
  return (
    <>
      <h1 className="sr-only">Answer the Question</h1>
      <div className="speaker-row flex items-center gap-4 pr-4">
        <Avatar size="size-28" />
        <div className="lab-bubble lab-tail-left speaker-ring min-w-0 rounded-2xl bg-surface px-4 py-3"><Line /></div>
      </div>
      <h2 className="mt-2 text-xl font-semibold">Answer</h2>
      <Chips picked={picked} setPicked={setPicked} />
    </>
  )
}

function VariantB({ picked, setPicked }) {
  return (
    <>
      <h1 className="sr-only">Answer the Question</h1>
      <div className="speaker-row flex items-end gap-4 pr-4">
        <Avatar size="size-28" />
        <div className="lab-bubble lab-tail-left-low speaker-ring mb-4 min-w-0 rounded-2xl bg-surface px-4 py-3"><Line /></div>
      </div>
      <Chips picked={picked} setPicked={setPicked} tone="lab-reply-b"
        label={<p className="mb-1.5 text-sm font-semibold text-muted">Answer</p>} />
    </>
  )
}

function VariantC({ picked, setPicked }) {
  return (
    <>
      <h1 className="sr-only">Answer the Question</h1>
      <div className="lab-stage speaker-row -mx-4 flex flex-col items-center justify-center gap-4 px-4 py-5 lg:flex-row lg:gap-6">
        <Avatar size="size-28 lg:size-32" />
        <div className="lab-bubble lab-tail-c speaker-ring min-w-0 rounded-2xl bg-surface px-5 py-4"><Line /></div>
      </div>
      <h2 className="mt-1 text-3xl font-bold">Answer</h2>
      <Chips picked={picked} setPicked={setPicked} tone="lab-reply-c" />
    </>
  )
}

function Screen({ variant }) {
  const [picked, setPicked] = useState([])
  const V = { A: VariantA, B: VariantB, C: VariantC }[variant]
  return (
    // Lesson.jsx's column: phone width, a 56rem column on wide screens.
    <main className={`lesson lab-screen-${variant} mx-auto flex min-h-dvh max-w-md flex-col px-4 pt-[max(0.75rem,env(safe-area-inset-top))] lg:max-w-4xl`}>
      <header className="sticky top-0 z-10 -mx-4 flex items-center gap-3 bg-bg px-4 pb-2">
        <button type="button" aria-label="Leave lesson" className="icon-btn -ml-2"><IconClose /></button>
        <ProgressBar value={0.35} />
      </header>
      <div className="q-enter flex flex-1 flex-col gap-5 pt-5 pb-[max(1rem,env(safe-area-inset-bottom))]">
        <V picked={picked} setPicked={setPicked} />
        <CheckRow picked={picked} />
      </div>
    </main>
  )
}

// ---------------------------------------------------------------------------------------------------------------
// The lab: device frames (iframes, so each screen gets the device's own width and the app's breakpoints apply).

const frameUrl = (v, theme) => `${location.pathname}?frame=${v}&theme=${theme}`

function Frame({ v, device, theme, maxW }) {
  const d = DEVICES[device]
  const scale = Math.min(1, maxW / d.w)
  return (
    <figure className="flex min-w-0 flex-col gap-2">
      <figcaption className="flex flex-col gap-0.5">
        <span className="font-semibold">{v}: {VARIANTS[v].name}</span>
        <span className="text-sm text-muted">{VARIANTS[v].note}</span>
        <a href={frameUrl(v, theme)} target="_blank" rel="noreferrer" className="self-start text-sm text-muted underline decoration-line underline-offset-4">Open Full Screen</a>
      </figcaption>
      <div className="lab-device" style={{ width: d.w * scale, height: d.h * scale }}>
        <iframe title={`Variant ${v}, ${d.name}, ${theme}`} src={frameUrl(v, theme)} style={{ width: d.w, height: d.h, transform: `scale(${scale})` }} />
      </div>
    </figure>
  )
}

function Seg({ label, value, options, onChange }) {
  return (
    <div role="radiogroup" aria-label={label} className="flex flex-wrap items-center gap-2">
      <span className="text-sm font-medium text-muted">{label}</span>
      {options.map(([k, name]) => (
        <button key={k} type="button" role="radio" aria-checked={value === k} onClick={() => onChange(k)} className={`choice min-h-10 py-1 text-base ${value === k ? 'choice-selected' : ''}`}>{name}</button>
      ))}
    </div>
  )
}

function useWidth(ref) {
  const [w, setW] = useState(800)
  useEffect(() => {
    if (!ref.current) return undefined
    const ro = new ResizeObserver(([e]) => setW(e.contentRect.width))
    ro.observe(ref.current)
    return () => ro.disconnect()
  }, [ref])
  return w
}

const STORE = 'tamago-answer-lab'
function Lab() {
  const saved = (() => { try { return JSON.parse(localStorage.getItem(STORE)) ?? {} } catch { return {} } })()
  const [show, setShow] = useState(saved.show ?? 'A')
  const [device, setDevice] = useState(saved.device ?? 'iphone')
  const [theme, setTheme] = useState(saved.theme ?? 'light')
  useEffect(() => { try { localStorage.setItem(STORE, JSON.stringify({ show, device, theme })) } catch { /* private mode */ } }, [show, device, theme])
  const area = useRef(null)
  const width = useWidth(area)
  const list = show === 'all' ? ['A', 'B', 'C'] : [show]
  const gap = 24
  const maxW = show === 'all' ? (width - gap * 2) / 3 : width
  return (
    <main className="mx-auto flex max-w-[110rem] flex-col gap-6 px-4 py-6">
      <header className="flex flex-col gap-2">
        <h1 className="text-2xl font-semibold">Answer Bubble Lab</h1>
        <p className="max-w-3xl text-muted">In Answer the Question, a speaker asks something in the course language and the learner answers in that language. Testers couldn’t tell they should answer rather than translate. Three ways to make that plain, on one sample: <span lang="fr">{SAMPLE.question}</span> ({SAMPLE.english}). Branch lab/answer-bubble only; nothing here is in the app.</p>
        <p className="max-w-3xl text-sm text-muted">Question types where a speaker asks and the learner replies in the course language: QT09 Answer the Question, in all three forms (V0901 heard, answered with chips, rounds 3 and 4; V0902 heard, answered by typing, round 5; V0903 written out, for Can’t Listen Now). Outside lessons, QT21 Conversation (the Conversations partner) works the same way, but it’s already a chat screen.</p>
      </header>
      <div className="flex flex-col gap-3">
        <Seg label="Show" value={show} onChange={setShow} options={[['A', 'A'], ['B', 'B'], ['C', 'C'], ['all', 'All Three']]} />
        <Seg label="Device" value={device} onChange={setDevice} options={Object.entries(DEVICES).map(([k, d]) => [k, d.name])} />
        <Seg label="Theme" value={theme} onChange={setTheme} options={[['light', 'Light'], ['dark', 'Dark']]} />
      </div>
      <div ref={area} className="grid items-start" style={{ gap, gridTemplateColumns: `repeat(${list.length}, minmax(0, 1fr))` }}>
        {list.map((v) => <Frame key={`${v}-${theme}-${device}`} v={v} device={device} theme={theme} maxW={maxW} />)}
      </div>
    </main>
  )
}

const frame = params.get('frame')
if (frame && VARIANTS[frame]) {
  const theme = params.get('theme')
  if (theme === 'light' || theme === 'dark') document.documentElement.dataset.theme = theme
  document.title = `${frame}: ${VARIANTS[frame].name}`
}
createRoot(document.getElementById('root')).render(<StrictMode>{frame && VARIANTS[frame] ? <Screen variant={frame} /> : <Lab />}</StrictMode>)
