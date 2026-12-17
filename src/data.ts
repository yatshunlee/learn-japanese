import grammarCsv from '../data/grammar.csv?raw';
import vocabularyCsv from '../data/vocabulary.csv?raw';

export type VocabularyEntry = {
  kanji: string;
  furigana: string;
  romaji: string;
  meaning: string;
  row: string;
};

export type GrammarQuestion = {
  id: string;
  category: 'Grammar';
  topic: string;
  question: string;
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

export const vocabularyList: VocabularyEntry[] = parseTable(vocabularyCsv, [
  'kanji',
  'furigana',
  'romaji',
  'meaning',
  'row',
]).map((entry) => ({
  kanji: entry.kanji,
  furigana: entry.furigana,
  romaji: entry.romaji,
  meaning: entry.meaning,
  row: entry.row,
}));

export const grammarQuestions: GrammarQuestion[] = parseTable(grammarCsv, [
  'id',
  'topic',
  'question',
  'romaji',
  'option1',
  'option2',
  'option3',
  'option4',
  'answer',
  'explanation',
]).map((entry) => {
  const answer = Number(entry.answer);
  if (!Number.isInteger(answer) || answer < 1 || answer > 4) {
    throw new Error(`Invalid answer index for grammar question "${entry.id}".`);
  }

  return {
    id: entry.id,
    category: 'Grammar',
    topic: entry.topic,
    question: entry.question,
    romaji: entry.romaji,
    options: [entry.option1, entry.option2, entry.option3, entry.option4],
    answer: answer - 1,
    explanation: entry.explanation,
  };
});
