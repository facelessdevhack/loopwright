import { readSkill, sentences } from './helpers.js';
import { itemsOf } from './skill-text.js';

export const skill = () => readSkill('triage');
/** The skill without its header, whose description would otherwise count as an instruction. */
export const body = () => skill().replace(/^---\n[\s\S]*?\n---\n/, '');

const holding = (parts: string[], needles: RegExp[]) => parts.filter((part) => needles.every((n) => n.test(part)));
export const itemsWith = (...needles: RegExp[]) => holding(itemsOf(body()), needles);
export const sentencesWith = (...needles: RegExp[]) => holding(sentences(body()), needles);
