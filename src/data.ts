import grammarCsv from '../data/grammar.csv?raw';
import n5IntensiveCsv from '../data/n5_intensive_new.csv?raw';
import vocabularyCsv from '../data/vocabulary.csv?raw';

export type VocabularyEntry = {
  kanji: string;
  furigana: string;
  romaji: string;
  meaning: string;
  row: string;
  category: string;
};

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

function parseCsv(csv: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;
  const text = csv.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');

  for (let index = 0; index < text.length; index += 1) {
    const character = text[index];

    if (character === '"') {
      if (inQuotes && text[index + 1] === '"') {
        field += '"';
        index += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (character === ',' && !inQuotes) {
      row.push(field.trim());
      field = '';
    } else if (character === '\n' && !inQuotes) {
      row.push(field.trim());
      if (row.some((cell) => cell !== '')) rows.push(row);
      row = [];
      field = '';
    } else {
      field += character;
    }
  }

  if (inQuotes) throw new Error('Unclosed quoted field in dataset CSV.');
  row.push(field.trim());
  if (row.some((cell) => cell !== '')) rows.push(row);
  return rows;
}

function parseTable(csv: string, requiredHeaders: string[]): Record<string, string>[] {
  const [headers, ...rows] = parseCsv(csv);
  if (!headers) throw new Error('Dataset CSV is empty.');

  const missingHeaders = requiredHeaders.filter((header) => !headers.includes(header));
  if (missingHeaders.length > 0) {
    throw new Error(`Dataset CSV is missing columns: ${missingHeaders.join(', ')}.`);
  }

  return rows.map((row, index) => {
    if (row.length !== headers.length) {
      throw new Error(`Dataset CSV row ${index + 2} has an unexpected number of columns.`);
    }
    return Object.fromEntries(headers.map((header, column) => [header, row[column]]));
  });
}

function hideKanjiMeaningHint(questionTranslation: string): string {
  const englishTranslation = questionTranslation.split(' / ')[0].trim();
  const closingQuote = englishTranslation.indexOf('」');
  const questionMark = englishTranslation.indexOf('?', closingQuote + 1);

  if (closingQuote !== -1 && questionMark !== -1) {
    return `${englishTranslation.slice(0, closingQuote + 1)}${englishTranslation.slice(questionMark)}`;
  }

  return englishTranslation;
}

export const vocabularyList: VocabularyEntry[] = parseTable(vocabularyCsv, [
  'kanji',
  'furigana',
  'romaji',
  'meaning',
  'row',
  'category',
]).map((entry) => ({
  kanji: entry.kanji,
  furigana: entry.furigana,
  romaji: entry.romaji,
  meaning: entry.meaning,
  row: entry.row,
  category: entry.category,
}));

export const grammarQuestions: GrammarQuestion[] = parseTable(grammarCsv, [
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
});

export const n5PilotQuestions: PilotQuestion[] = parseTable(n5IntensiveCsv, [
  'id',
  'type',
  'category',
  'question',
  'answer',
  'option_2',
  'option_3',
  'option_4',
  'explanation',
  'question_translation',
]).map((entry) => ({
  id: entry.id,
  category: 'N5 Pilot',
  topic: entry.category,
  question: entry.question,
  subtitleHint: entry.type === '3 Hiragana→Kanji'
    ? hideKanjiMeaningHint(entry.question_translation)
    : entry.question_translation.split(' / ')[0].trim(),
  romaji: '',
  options: [entry.answer, entry.option_2, entry.option_3, entry.option_4],
  answer: 0,
  explanation: entry.explanation,
}));
