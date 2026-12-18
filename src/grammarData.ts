import grammarCsvUrl from '../data/grammar.csv?url';
import { parseTable } from './csv';

export type GrammarQuestion = {
  id: string;
  category: 'Grammar';
  topic: string;
  topicGroup: string;
  question: string;
  subtitleHint: string;
  romaji: string;
  options: string[];
  answer: number;
  explanation: string;
};

let grammarPromise: Promise<GrammarQuestion[]> | null = null;

export function loadGrammarQuestions(): Promise<GrammarQuestion[]> {
  if (!grammarPromise) {
    grammarPromise = fetch(grammarCsvUrl)
      .then((response) => {
        if (!response.ok) throw new Error(`Failed to load grammar questions (${response.status})`);
        return response.text();
      })
      .then((csv) => parseTable(csv, [
        'id',
        'topic_group',
        'grammar_point',
        'question_type',
        'prompt_jp',
        'prompt_en',
        'options',
        'answer',
        'explanation',
        'distractor_notes',
      ]).map((entry) => {
        const options = entry.question_type === 'star_ordering'
          ? entry.options.split(/(?:^|\s)\d+\.\s*/).filter(Boolean)
          : entry.options.split('|').map((option) => option.trim());
        const answer = options.indexOf(entry.answer);

        if (options.length !== 4 || answer === -1) {
          throw new Error(`Invalid options or answer for grammar question "${entry.id}".`);
        }

        return {
          id: entry.id,
          category: 'Grammar',
          topic: entry.grammar_point,
          topicGroup: entry.topic_group,
          question: entry.prompt_jp,
          subtitleHint: entry.prompt_en,
          romaji: '',
          options,
          answer,
          explanation: `${entry.explanation} ${entry.distractor_notes}`,
        };
      }));
  }
  return grammarPromise;
}
