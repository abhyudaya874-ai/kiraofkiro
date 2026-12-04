import { Card, Field, Shell, html, mount, useLocal } from "../_kit/kit.js";
import { Flashcards, Narrated, Quiz, fillStory } from "../_kit/parts.js";

// Frankenbook's mad-lib inputs become a story read aloud with each word lit as it is spoken; Lowkeygenius then turns the same story into a
// lesson: flashcards and a quiz about what happened in it.
const TALE = "On a {weather} night, {hero} crept into the {place} carrying a {object}. A {creature} rose from the dust and whispered, \"Only {number} of you will leave.\" {hero} lifted the {object}, said \"{word}\", and the {creature} fled into the {place} forever.";
const BLANKS = [["hero", "a hero's name", "Mina"], ["weather", "a kind of weather", "foggy"], ["place", "a place", "library"], ["object", "an object", "lantern"], ["creature", "a creature", "moth king"], ["number", "a number", "three"], ["word", "a magic word", "Begone"]];
function useWords() { return useLocal("words", Object.fromEntries(BLANKS.map(([k, , d]) => [k, d]))); }
function Write() {
  const [w, setW] = useWords();
  return html`<div className="grid2" style=${{ alignItems: "start" }}>
    <${Card} title="Your words">${BLANKS.map(([k, label]) => html`<div key=${k} style=${{ marginBottom: 10 }}><${Field} label=${label} value=${w[k]} onChange=${(v) => setW({ ...w, [k]: v.slice(0, 24) })} /></div>`)}</${Card}>
    <${Card} title="Your story"><${Narrated} text=${fillStory(TALE, w)} /></${Card}>
  </div>`;
}
function Learn() {
  const [w] = useWords();
  const cards = [["Who is the hero?", w.hero], ["Where does it happen?", `the ${w.place}`], ["What rose from the dust?", `a ${w.creature}`], ["What did the hero carry?", `a ${w.object}`], ["The magic word?", `"${w.word}"`], ["The night was…", w.weather]];
  return html`<div className="col"><p className="lead">Click a card to turn it. Every card is made from the words you wrote.</p><${Flashcards} cards=${cards} /></div>`;
}
function Test() {
  const [w] = useWords();
  const items = [
    [`Where did ${w.hero} go?`, `the ${w.place}`, ["the cellar", "the forest"].filter((x) => x !== `the ${w.place}`)],
    ["What did the creature say?", `only ${w.number} will leave`, ["nobody leaves", "come back tomorrow"]],
    ["How did it end?", `the ${w.creature} fled`, ["the hero fled", "they became friends"]],
  ];
  return html`<${Quiz} items=${items} />`;
}
mount(() => html`<${Shell} screens=${[{ id: "write", label: "1 · Write the tale", render: () => html`<${Write} />` }, { id: "learn", label: "2 · Flashcards", render: () => html`<${Learn} />` }, { id: "test", label: "3 · Quiz", render: () => html`<${Test} />` }]} />`);
