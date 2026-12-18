import vocabularyCsvUrl from '../data/vocabulary.csv?url';
import { parseTable } from './csv';

export type VocabularyEntry = {
  kanji: string;
  furigana: string;
  romaji: string;
  meaning: string;
  row: string;
  category: string;
};

let vocabularyPromise: Promise<VocabularyEntry[]> | null = null;

export function loadVocabularyList(): Promise<VocabularyEntry[]> {
  if (!vocabularyPromise) {
    vocabularyPromise = fetch(vocabularyCsvUrl)
      .then((response) => {
        if (!response.ok) throw new Error(`Failed to load vocabulary (${response.status})`);
        return response.text();
      })
      .then((csv) => parseTable(csv, [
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
      })));
  }
  return vocabularyPromise;
}
