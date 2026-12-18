import n5IntensiveCsvUrl from '../data/n5_intensive.csv?url';
import { parseTable } from './csv';

export type PilotQuestion = {
  id: string;
  category: 'N5 Pilot';
  topic: string;
  question: string;
  subtitleHint: string;
  romaji: string;
  options: string[];
  answer: number;
  explanation: string;
};

let pilotPromise: Promise<PilotQuestion[]> | null = null;

export function loadN5PilotQuestions(): Promise<PilotQuestion[]> {
  if (!pilotPromise) {
    pilotPromise = fetch(n5IntensiveCsvUrl)
      .then((response) => {
        if (!response.ok) throw new Error(`Failed to load N5 Pilot questions (${response.status})`);
        return response.text();
      })
      .then((csv) => parseTable(csv, [
        'id',
        'type',
        'category',
        'question',
        'answer',
        'option_2',
        'option_3',
        'option_4',
        'explanation',
      ]).map((entry) => ({
        id: entry.id,
        category: 'N5 Pilot',
        topic: entry.category,
        question: entry.question,
        subtitleHint: entry.type,
        romaji: '',
        options: [entry.answer, entry.option_2, entry.option_3, entry.option_4],
        answer: 0,
        explanation: entry.explanation,
      })));
  }
  return pilotPromise;
}
