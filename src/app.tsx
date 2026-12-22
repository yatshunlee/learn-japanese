import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  BookOpen,
  Languages,
  CheckCircle2,
  XCircle,
  ArrowRight,
  ArrowLeft,
  RotateCcw,
  Eye,
  EyeOff,
  Moon,
  Sun,
  Info,
  FileSpreadsheet,
  Shuffle,
  ChevronRight,
  Layers,
  Search,
  List,
  Volume2,
  VolumeX
} from 'lucide-react';
import {
  grammarQuestions as GRAMMAR_QUESTIONS,
  n5PilotQuestions as N5_PILOT_QUESTIONS,
  vocabularyList as N5_VOCAB_LIST
} from './data';

function getHktDateKey(date = new Date()) {
  const dateParts = Object.fromEntries(
    new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Hong_Kong',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit'
    })
      .formatToParts(date)
      .map(({ type, value }) => [type, value])
  );
  return `${dateParts.year}${dateParts.month}${dateParts.day}`;
}

function createSeededRandom(seed) {
  let state = 2166136261;
  for (let i = 0; i < seed.length; i += 1) {
    state = Math.imul(state ^ seed.charCodeAt(i), 16777619);
  }

  return () => {
    let value = (state += 0x6d2b79f5);
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

const JAPANESE_AUDIO_QUESTION_TYPES = new Set(['kanji-to-kana', 'kana-to-kanji']);
const VOICE_MODE_LABELS = {
  on: 'Voice on',
  'auto-question': 'Voice on with automatic question pronunciation',
  off: 'Voice off'
};
const VOICE_RATES = [0.8, 1];
const NUMBER_VOCAB_CATEGORY = 'numbers, counters & measurements';
const BASIC_NUMBER_READINGS = [
  'ぜろ', 'いち', 'に', 'さん', 'し', 'ご', 'ろく', 'はち',
  'きゅう', 'く', 'じゅう', 'ひゃく', 'せん', 'まん', 'はん', 'はんぶん'
];
const MEASUREMENT_READINGS = ['きろ', 'ぐらむ', 'めーとる', 'り', 'えん'];
const COUNTER_ROW_ORDER = [
  'つ', '人', '枚', '本', '匹', '台', '個', '歳/才', '回', '階', '週', '週間', 'か月', '年'
];
const COUNTER_GROUPS_BY_MEANING = [
  [/\bthings?\b/i, 'つ'],
  [/\b(?:person|people)\b/i, '人'],
  [/flat object/i, '枚'],
  [/long object/i, '本'],
  [/small animals?/i, '匹'],
  [/machines?|vehicles?/i, '台'],
  [/small objects?/i, '個'],
  [/years? old|age/i, '歳/才'],
  [/\btimes?\b/i, '回'],
  [/floors?/i, '階'],
  [/weeks?/i, '週'],
  [/months?/i, 'か月'],
  [/years?/i, '年']
];
const COUNT_NUMBER_ORDER = new Map([
  ['one', 1], ['first', 1], ['two', 2], ['second', 2],
  ['three', 3], ['third', 3], ['four', 4], ['fourth', 4],
  ['five', 5], ['fifth', 5], ['six', 6], ['sixth', 6],
  ['seven', 7], ['seventh', 7], ['eight', 8], ['eighth', 8],
  ['nine', 9], ['ninth', 9], ['ten', 10], ['tenth', 10]
]);

function containsJapaneseText(text) {
  return /[\u3040-\u30ff\u3400-\u9fff]/.test(text);
}

function getCounterGroupOrder(word) {
  const rowOrder = COUNTER_ROW_ORDER.indexOf(word.row);
  if (rowOrder !== -1) return rowOrder;

  const group = COUNTER_GROUPS_BY_MEANING.find(([pattern]) => pattern.test(word.meaning));
  return group ? COUNTER_ROW_ORDER.indexOf(group[1]) : COUNTER_ROW_ORDER.length;
}

function getCounterNumberOrder(word) {
  const numberWord = word.meaning.match(
    /^(one|first|two|second|three|third|four|fourth|five|fifth|six|sixth|seven|seventh|eight|eighth|nine|ninth|ten|tenth)\b/i
  )?.[1]?.toLowerCase();
  return COUNT_NUMBER_ORDER.get(numberWord) ?? Number.POSITIVE_INFINITY;
}

function isCounterDefinition(word) {
  return word.row === 'Counter' || word.kanji.startsWith('〜') || word.kanji === '番号';
}

function getNumberBrowseSections(words) {
  const numberOrder = new Map(BASIC_NUMBER_READINGS.map((reading, index) => [reading, index]));
  const measurementOrder = new Map(MEASUREMENT_READINGS.map((reading, index) => [reading, index]));
  const isMeasurement = (word) => measurementOrder.has(word.furigana) || word.row === '円';
  const numbers = words
    .filter(
      (word) =>
        numberOrder.has(word.furigana) &&
        !isCounterDefinition(word) &&
        !isMeasurement(word)
    )
    .sort((a, b) => numberOrder.get(a.furigana) - numberOrder.get(b.furigana));
  const measurements = words
    .filter(isMeasurement)
    .sort((a, b) => {
      const getOrder = (word) =>
        measurementOrder.get(word.furigana) ?? measurementOrder.get('えん');
      return getOrder(a) - getOrder(b);
    });
  const counters = words.filter(
    (word) =>
      !isMeasurement(word) &&
      (isCounterDefinition(word) || !numberOrder.has(word.furigana))
  );
  const counterDefinitions = counters.filter(isCounterDefinition);
  const counterExamples = counters.filter(
    (word) => !isCounterDefinition(word)
  ).sort(
    (a, b) =>
      getCounterGroupOrder(a) - getCounterGroupOrder(b) ||
      getCounterNumberOrder(a) - getCounterNumberOrder(b)
  );

  return [
    { title: 'Numbers', words: numbers },
    { title: 'Counters', words: [...counterDefinitions, ...counterExamples] },
    { title: 'Measurements', words: measurements }
  ].filter((section) => section.words.length > 0);
}

function normalizeJapanesePronunciation(text) {
  const withParticleReadings = text.replace(
    /(^|[\s、。！？!?])([^\s、。！？!?]+)\s*は(?=$|[\s、。！？!?])/g,
    (match, boundary, stem) =>
      stem === 'は' ? match : `${boundary}${stem}わ`
  );

  return withParticleReadings.replace(
    /([\u3040-\u30ff])\s+([\u3040-\u30ff])/g,
    '$1$2'
  );
}

function getQuestionPronunciation(question) {
  const text = question?.vocabMeta?.furigana ?? question?.question;
  return text
    ?.replace(/^"[^"]+"\s*\/\s*/, '')
    .replace(/([「『])([^」』]+)([」』])/g, (match, openingQuote, word, closingQuote) => {
      const vocabularyEntry = N5_VOCAB_LIST.find((entry) => entry.kanji === word);
      return vocabularyEntry
        ? `${openingQuote}${vocabularyEntry.furigana}${closingQuote}`
        : match;
    });
}

function getVocabularyEntryForOption(question, option) {
  return N5_VOCAB_LIST.find(
    (entry) =>
      entry.meaning === option ||
      entry.kanji === option ||
      entry.furigana === option ||
      `${entry.kanji}（${entry.furigana}）` === option
  );
}

function getPreferredJapaneseVoice(voices) {
  return (
    voices.find((voice) => /google/i.test(voice.name)) ??
    voices.find((voice) => /kyoko/i.test(voice.name)) ??
    voices.find((voice) => /hattori/i.test(voice.name)) ??
    voices.find((voice) => /o-ren/i.test(voice.name)) ??
    voices[0]
  );
}

function VocabularyAnswerCard({ entry, label, option, isCorrect }) {
  const tone = isCorrect
    ? 'border-emerald-200 text-emerald-800'
    : 'border-red-200 text-red-800';

  return (
    <section className={`bg-white rounded-xl p-3 border ${tone}`}>
      <h3 className="font-semibold text-sm">{label}</h3>
      {entry ? (
        <dl className="mt-2 grid grid-cols-3 gap-3 text-sm">
          <div>
            <dt className="text-xs text-slate-600">Kanji</dt>
            <dd className="font-bold text-slate-900">{entry.kanji}</dd>
          </div>
          <div>
            <dt className="text-xs text-slate-600">Reading</dt>
            <dd className="font-bold text-rose-700">{entry.furigana}</dd>
          </div>
          <div>
            <dt className="text-xs text-slate-600">Romaji</dt>
            <dd className="font-medium text-indigo-700">{entry.romaji}</dd>
          </div>
          <div className="col-span-3">
            <dt className="text-xs text-slate-600">Meaning</dt>
            <dd className="font-semibold text-slate-800">{entry.meaning}</dd>
          </div>
        </dl>
      ) : (
        <p className="mt-1 font-semibold text-slate-900">{option}</p>
      )}
    </section>
  );
}

function shouldSpeakJapaneseAnswer(question, option) {
  return (
    JAPANESE_AUDIO_QUESTION_TYPES.has(question?.questionType) ||
    containsJapaneseText(option)
  );
}

function hiraganaToKatakana(text) {
  return text
    .replace(/[\u3041-\u3096]/g, (character) =>
      String.fromCharCode(character.charCodeAt(0) + 0x60)
    )
    .replace(/\s+/g, '');
}

// ============================================================================
// DYNAMIC DISTRACTOR GENERATOR FOR NIHONGO ICHIBAN VOCAB
// ============================================================================
function generateVocabQuestions(vocabEntries, allVocabPool, mode = 'jp-to-en', random = Math.random) {
  return vocabEntries.map((entry, i) => {
    // Determine question direction
    const hasKanji = entry.kanji && entry.kanji !== entry.furigana;
    let qType = mode;
    if (mode === 'mixed') {
      const types = hasKanji
        ? ['jp-to-en', 'en-to-jp', 'kanji-to-kana', 'kana-to-kanji']
        : ['jp-to-en', 'en-to-jp'];
      qType = types[i % types.length];
    } else if (['kanji-to-kana', 'kana-to-kanji'].includes(mode) && !hasKanji) {
      qType = 'jp-to-en';
    }

    const displayJP = hasKanji ? `${entry.kanji}（${entry.furigana}）` : entry.furigana;

    // Build plausible distractor pool ensuring no duplicate meanings or furigana readings
    const isKanjiToKana = qType === 'kanji-to-kana';
    const isKanaToKanji = qType === 'kana-to-kanji';
    const isJpToEn = qType === 'jp-to-en';

    const distractors = [];
    const seenFurigana = new Set([entry.furigana]);
    const seenMeaning = new Set([entry.meaning]);
    const seenKanji = new Set([entry.kanji]);

    if (isKanjiToKana) {
      // Priority 1: Real N5 words with the same first and last furigana characters
      const firstChar = entry.furigana.slice(0, 1);
      const endingChar = entry.furigana.slice(-1);
      const sameBoundaryPool = allVocabPool
        .filter(
          (v) =>
            v.furigana !== entry.furigana &&
            v.meaning !== entry.meaning &&
            v.furigana.slice(0, 1) === firstChar &&
            v.furigana.slice(-1) === endingChar
        )
        .sort(() => random() - 0.5);
      const fallbackPool = allVocabPool
        .filter((v) => v.meaning !== entry.meaning && v.furigana !== entry.furigana)
        .sort(() => random() - 0.5);

      for (const candidate of [...sameBoundaryPool, ...fallbackPool]) {
        if (distractors.length >= 3) break;
        if (!seenMeaning.has(candidate.meaning) && !seenFurigana.has(candidate.furigana)) {
          seenMeaning.add(candidate.meaning);
          seenFurigana.add(candidate.furigana);
          distractors.push(candidate);
        }
      }
    } else {
      const sameRowPool = allVocabPool.filter(
        (v) =>
          v.meaning !== entry.meaning &&
          v.furigana !== entry.furigana &&
          (!isKanaToKanji ||
            (v.kanji && v.kanji !== v.furigana && !seenKanji.has(v.kanji))) &&
          v.row === entry.row
      );
      const fallbackPool = allVocabPool.filter(
        (v) =>
          v.meaning !== entry.meaning &&
          v.furigana !== entry.furigana &&
          (!isKanaToKanji ||
            (v.kanji && v.kanji !== v.furigana && !seenKanji.has(v.kanji)))
      );
      const sourcePool = sameRowPool.length >= 3 ? sameRowPool : fallbackPool;
      const shuffledSource = [...sourcePool].sort(() => random() - 0.5);

      for (const candidate of shuffledSource) {
        if (distractors.length >= 3) break;
        if (
          !seenMeaning.has(candidate.meaning) &&
          !seenFurigana.has(candidate.furigana) &&
          (!isKanaToKanji || !seenKanji.has(candidate.kanji))
        ) {
          seenMeaning.add(candidate.meaning);
          seenFurigana.add(candidate.furigana);
          seenKanji.add(candidate.kanji);
          distractors.push(candidate);
        }
      }
    }

    const choices = [...distractors, entry].sort(() => random() - 0.5);
    const answerIndex = choices.findIndex((c) => c === entry);

    if (isKanjiToKana) {
      return {
        id: `vocab-k2k-${entry.row}-${entry.romaji}-${i}-${random().toString(36).slice(2, 5)}`,
        category: 'Vocab',
        topic: `N5 Vocab (${entry.row})`,
        question: entry.kanji,
        subtitleHint: `(${entry.meaning})`,
        romaji: '', // Do not spoil pronunciation before answering
        options: choices.map((c) => c.furigana),
        answer: answerIndex,
        explanation: `${entry.kanji} (${entry.furigana} / ${entry.romaji}) = ${entry.meaning}`,
        vocabMeta: entry,
        questionType: 'kanji-to-kana'
      };
    }

    if (isKanaToKanji) {
      return {
        id: `vocab-kana2k-${entry.row}-${entry.romaji}-${i}-${random().toString(36).slice(2, 5)}`,
        category: 'Vocab',
        topic: `N5 Vocab (${entry.row})`,
        question: entry.furigana,
        romaji: '',
        options: choices.map((c) => c.kanji),
        answer: answerIndex,
        explanation: `${entry.kanji} (${entry.furigana} / ${entry.romaji}) = ${entry.meaning}`,
        vocabMeta: entry,
        questionType: 'kana-to-kanji'
      };
    }

    return {
      id: `vocab-${entry.row}-${entry.romaji}-${i}-${random().toString(36).slice(2, 5)}`,
      category: 'Vocab',
      topic: `N5 Vocab (${entry.row})`,
      question: isJpToEn ? displayJP : entry.meaning,
      romaji: isJpToEn ? entry.romaji : 'Match the Japanese word',
      options: choices.map((c) =>
        isJpToEn
          ? c.meaning
          : c.kanji && c.kanji !== c.furigana
          ? `${c.kanji}（${c.furigana}）`
          : c.furigana
      ),
      answer: answerIndex,
      explanation: `${displayJP} [${entry.romaji}] means "${entry.meaning}".`,
      vocabMeta: entry,
      questionType: qType
    };
  });
}

// ============================================================================
// MAIN APPLICATION COMPONENT
// ============================================================================
export default function App() {
  const [customQuestions, setCustomQuestions] = useState(() => {
    try {
      const saved = localStorage.getItem('n5_custom_questions');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  const [showRomaji, setShowRomaji] = useState(true);
  const [voiceMode, setVoiceMode] = useState(() => {
    try {
      const savedVoiceMode = localStorage.getItem('n5_voice_mode');
      if (Object.prototype.hasOwnProperty.call(VOICE_MODE_LABELS, savedVoiceMode)) {
        return savedVoiceMode;
      }
      return localStorage.getItem('n5_voice_enabled') === 'false' ? 'off' : 'auto-question';
    } catch (error) {
      console.error('Failed to read voice preference', error);
      return 'auto-question';
    }
  });
  const [voiceRate, setVoiceRate] = useState(() => {
    try {
      const savedRate = Number(localStorage.getItem('n5_voice_rate'));
      return VOICE_RATES.includes(savedRate) ? savedRate : 0.8;
    } catch (error) {
      console.error('Failed to read voice speed preference', error);
      return 0.8;
    }
  });
  const isVoiceEnabled = voiceMode !== 'off';
  const [isDarkMode, setIsDarkMode] = useState(() => {
    try {
      const savedTheme = localStorage.getItem('n5_theme');
      if (savedTheme === 'dark') return true;
      if (savedTheme === 'light') return false;
      return window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false;
    } catch (error) {
      console.error('Failed to read appearance preference', error);
      return false;
    }
  });
  const [practiceMode, setPracticeMode] = useState('daily');
  const [quizMode, setQuizMode] = useState('kana-to-kanji');
  const [quizLength, setQuizLength] = useState(10); // 5 | 10 | 15
  const [japaneseVoices, setJapaneseVoices] = useState([]);

  // Navigation: 'topics' | 'browse' | 'quiz' | 'results'
  const [view, setView] = useState('topics');
  const [activeTab, setActiveTab] = useState('N5 Pilot'); // 'N5 Pilot' | 'Grammar' | 'Vocab'

  // Browse search & filter state
  const [searchQuery, setSearchQuery] = useState('');
  const [browseCategory, setBrowseCategory] = useState('All');

  // Active quiz state
  const [quizTitle, setQuizTitle] = useState('');
  const [quizQuestions, setQuizQuestions] = useState([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [selectedOption, setSelectedOption] = useState(null);
  const [isAnswerConfirmed, setIsAnswerConfirmed] = useState(false);
  const [speechError, setSpeechError] = useState('');
  const [answersLog, setAnswersLog] = useState([]);
  const nextQuestionButtonRef = useRef(null);
  const speechRequestRef = useRef(0);
  const speechPauseTimeoutRef = useRef(null);

  const createQuizRandom = () =>
    practiceMode === 'daily' ? createSeededRandom(getHktDateKey()) : Math.random;

  useEffect(() => {
    try {
      localStorage.setItem('n5_custom_questions', JSON.stringify(customQuestions));
    } catch (e) {
      console.error('Failed to save custom questions', e);
    }
  }, [customQuestions]);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', isDarkMode);
    try {
      localStorage.setItem('n5_theme', isDarkMode ? 'dark' : 'light');
    } catch (error) {
      console.error('Failed to save appearance preference', error);
    }
  }, [isDarkMode]);

  useEffect(() => {
    try {
      localStorage.setItem('n5_voice_mode', voiceMode);
      localStorage.setItem('n5_voice_enabled', String(isVoiceEnabled));
    } catch (error) {
      console.error('Failed to save voice preference', error);
    }

    if (!isVoiceEnabled && 'speechSynthesis' in window) {
      speechRequestRef.current += 1;
      if (speechPauseTimeoutRef.current !== null) {
        window.clearTimeout(speechPauseTimeoutRef.current);
        speechPauseTimeoutRef.current = null;
      }
      window.speechSynthesis.cancel();
    }
  }, [isVoiceEnabled, voiceMode]);

  useEffect(() => {
    try {
      localStorage.setItem('n5_voice_rate', String(voiceRate));
    } catch (error) {
      console.error('Failed to save voice speed preference', error);
    }
  }, [voiceRate]);

  useEffect(() => {
    if (!('speechSynthesis' in window)) return undefined;

    const updateJapaneseVoices = () => {
      setJapaneseVoices(
        window.speechSynthesis
          .getVoices()
          .filter((voice) => voice.lang.toLowerCase().startsWith('ja'))
      );
    };

    updateJapaneseVoices();
    window.speechSynthesis.addEventListener('voiceschanged', updateJapaneseVoices);
    return () => {
      window.speechSynthesis.removeEventListener('voiceschanged', updateJapaneseVoices);
    };
  }, []);

  useEffect(() => {
    if (isAnswerConfirmed) {
      nextQuestionButtonRef.current?.scrollIntoView({
        behavior: 'smooth',
        block: 'center'
      });
    }
  }, [isAnswerConfirmed]);

  const vocabCategories = useMemo(
    () => Array.from(new Set(N5_VOCAB_LIST.map((v) => v.category))),
    []
  );

  // Build Topic Cards (vocabulary categories + Grammar topics + pilot categories + custom topics)
  const topicCards = useMemo(() => {
    const cards = [];

    // 1. Vocabulary Category Decks
    vocabCategories.forEach((categoryName) => {
      const items = N5_VOCAB_LIST.filter((v) => v.category === categoryName);
      cards.push({
        key: `Vocab::${categoryName}`,
        category: 'Vocab',
        topic: categoryName,
        subtitle: `${items.length} words`,
        count: items.length,
        vocabEntries: items,
        isCustom: false
      });
    });

    // 2. Grammar Decks
    const gramMap = new Map();
    GRAMMAR_QUESTIONS.forEach((q) => {
      if (!gramMap.has(q.topicGroup)) gramMap.set(q.topicGroup, []);
      gramMap.get(q.topicGroup).push(q);
    });
    gramMap.forEach((qs, topicGroup) => {
      const topicName = topicGroup
        .split('_')
        .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
        .join(' ');
      cards.push({
        key: `Grammar::${topicGroup}`,
        category: 'Grammar',
        topic: topicName,
        subtitle: `${qs.length} questions`,
        count: qs.length,
        questions: qs,
        shuffleOptions: true,
        isCustom: false
      });
    });

    // 3. N5 Pilot Decks
    const pilotMap = new Map();
    N5_PILOT_QUESTIONS.forEach((q) => {
      const topicName = q.topic.startsWith('Grammar:')
        ? 'Grammar'
        : q.topic.startsWith('Vocab in context: Question words')
          ? 'Vocab in context: Question words and phrases'
          : q.topic;
      if (!pilotMap.has(topicName)) pilotMap.set(topicName, []);
      pilotMap.get(topicName).push(q);
    });
    pilotMap.forEach((questions, topicName) => {
      cards.push({
        key: `N5 Pilot::${topicName}`,
        category: 'N5 Pilot',
        topic: topicName,
        subtitle: `${questions.length} practice questions`,
        count: questions.length,
        questions,
        shuffleOptions: true,
        isCustom: false
      });
    });

    // 4. Custom CSV Decks
    const customMap = new Map();
    customQuestions.forEach((q) => {
      const key = `Custom::${q.category}::${q.topic}`;
      if (!customMap.has(key)) {
        customMap.set(key, {
          key,
          category: q.category,
          topic: q.topic,
          subtitle: 'Imported CSV',
          questions: [],
          isCustom: true
        });
      }
      customMap.get(key).questions.push(q);
    });
    customMap.forEach((val) => {
      cards.push({ ...val, count: val.questions.length });
    });

    return cards;
  }, [vocabCategories, customQuestions]);

  const filteredTopics = useMemo(() => {
    if (activeTab === 'Custom') return topicCards.filter((t) => t.isCustom);
    return topicCards.filter((t) => t.category === activeTab && !t.isCustom);
  }, [topicCards, activeTab]);

  // Filtered vocabulary for Browse view
  const filteredBrowseVocab = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return N5_VOCAB_LIST.filter((item) => {
      if (browseCategory !== 'All' && item.category !== browseCategory) return false;
      if (!q) return true;
      return (
        item.kanji.toLowerCase().includes(q) ||
        item.furigana.toLowerCase().includes(q) ||
        item.romaji.toLowerCase().includes(q) ||
        item.meaning.toLowerCase().includes(q)
      );
    });
  }, [searchQuery, browseCategory]);

  const groupedBrowseVocab = useMemo(() => {
    const groups = new Map();
    filteredBrowseVocab.forEach((item) => {
      if (!groups.has(item.category)) groups.set(item.category, []);
      groups.get(item.category).push(item);
    });

    return Array.from(groups.entries()).map(([category, words]) => ({
      category,
      wordCount: words.length,
      sections:
        category === NUMBER_VOCAB_CATEGORY
          ? getNumberBrowseSections(words)
          : [{ title: '', words }]
    }));
  }, [filteredBrowseVocab]);

  // Start a quiz from a vocab list or static question list
  const startVocabQuiz = (title, entries) => {
    const random = createQuizRandom();
    // For Kanji → Kana mode, prefer entries that actually have kanji different from furigana
    const kanjiOnly = entries.filter((e) => e.kanji && e.kanji !== e.furigana);
    const pool =
      ['kanji-to-kana', 'kana-to-kanji'].includes(quizMode) && kanjiOnly.length > 0
        ? kanjiOnly
        : entries;
    const shuffled = [...pool].sort(() => random() - 0.5).slice(0, quizLength);
    const qs = generateVocabQuestions(shuffled, entries, quizMode, random);
    setQuizTitle(title);
    setQuizQuestions(qs);
    setCurrentIndex(0);
    setSelectedOption(null);
    setIsAnswerConfirmed(false);
    setSpeechError('');
    setAnswersLog([]);
    setView('quiz');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const startStaticQuiz = (title, questionsList, shuffleOptions = false, questionLimit) => {
    const random = createQuizRandom();
    const selectedQuestions = questionLimit
      ? [...questionsList].sort(() => random() - 0.5).slice(0, questionLimit)
      : questionsList;
    const orderedDeck =
      practiceMode === 'daily'
        ? [...selectedQuestions].sort(() => random() - 0.5)
        : [...selectedQuestions];
    const deck = shuffleOptions
      ? orderedDeck.map((question) => {
          const options = question.options
            .map((option, index) => ({ option, index }))
            .sort(() => random() - 0.5);
          return {
            ...question,
            options: options.map(({ option }) => option),
            answer: options.findIndex(({ index }) => index === question.answer)
          };
        })
      : orderedDeck;
    setQuizTitle(title);
    setQuizQuestions(deck);
    setCurrentIndex(0);
    setSelectedOption(null);
    setIsAnswerConfirmed(false);
    setSpeechError('');
    setAnswersLog([]);
    setView('quiz');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const startMixedReview = () => {
    if (activeTab === 'Vocab') {
      startVocabQuiz('Learn Vocab Quick Mix', N5_VOCAB_LIST);
      return;
    }

    const sampleQuestions = (questions, count, random) =>
      [...questions].sort(() => random() - 0.5).slice(0, count);

    if (activeTab === 'Grammar') {
      startStaticQuiz(
        'Grammar Quick Mix',
        sampleQuestions(GRAMMAR_QUESTIONS, quizLength, createQuizRandom()),
        true
      );
      return;
    }

    if (activeTab === 'N5 Pilot') {
      startStaticQuiz(
        'N5 Pilot Quick Mix',
        sampleQuestions(N5_PILOT_QUESTIONS, quizLength, createQuizRandom()),
        true
      );
      return;
    }

    const random = createQuizRandom();
    const grammarCount = Math.min(Math.floor(quizLength / 3), GRAMMAR_QUESTIONS.length);
    const pilotCount = Math.min(Math.floor(quizLength / 3), N5_PILOT_QUESTIONS.length);
    const vocabCount = quizLength - grammarCount - pilotCount;
    const sampleVocab = [...N5_VOCAB_LIST]
      .sort(() => random() - 0.5)
      .slice(0, vocabCount);
    const vocabQuestions = generateVocabQuestions(
      sampleVocab,
      N5_VOCAB_LIST,
      'jp-to-en',
      random
    );
    const grammarQuestions = sampleQuestions(GRAMMAR_QUESTIONS, grammarCount, random);
    const pilotQuestions = sampleQuestions(N5_PILOT_QUESTIONS, pilotCount, random);
    startStaticQuiz(
      'Mixed N5 Review',
      [...vocabQuestions, ...grammarQuestions, ...pilotQuestions],
      true
    );
  };

  const retryQuiz = () => {
    setCurrentIndex(0);
    setSelectedOption(null);
    setIsAnswerConfirmed(false);
    setSpeechError('');
    setAnswersLog([]);
    setView('quiz');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const speakJapanese = (text, rate = voiceRate) => {
    if (!isVoiceEnabled) return;
    if (!('speechSynthesis' in window) || !('SpeechSynthesisUtterance' in window)) {
      setSpeechError('Speech playback is not supported in this browser.');
      return;
    }

    try {
      const requestId = speechRequestRef.current + 1;
      speechRequestRef.current = requestId;
      if (speechPauseTimeoutRef.current !== null) {
        window.clearTimeout(speechPauseTimeoutRef.current);
        speechPauseTimeoutRef.current = null;
      }
      window.speechSynthesis.cancel();
      window.speechSynthesis.resume();

      const segments = text.split(/(\(\s*\))/);
      let segmentIndex = 0;
      const playNextSegment = () => {
        if (requestId !== speechRequestRef.current) return;

        const segment = segments[segmentIndex];
        segmentIndex += 1;
        if (segment === undefined) return;
        if (/^\(\s*\)$/.test(segment)) {
          speechPauseTimeoutRef.current = window.setTimeout(() => {
            speechPauseTimeoutRef.current = null;
            playNextSegment();
          }, 300);
          return;
        }

        const pronunciationText = hiraganaToKatakana(
          normalizeJapanesePronunciation(segment)
        );
        if (!pronunciationText) {
          playNextSegment();
          return;
        }

        const utterance = new SpeechSynthesisUtterance(pronunciationText);
        utterance.lang = 'ja-JP';
        utterance.rate = rate;
        const japaneseVoice = getPreferredJapaneseVoice(japaneseVoices);
        if (japaneseVoice) utterance.voice = japaneseVoice;
        utterance.onend = playNextSegment;
        utterance.onerror = (event) => {
          console.error('Speech synthesis playback failed', event.error);
        };
        window.speechSynthesis.speak(utterance);
      };

      playNextSegment();
    } catch (error) {
      console.error('Failed to play the pronunciation', error);
    }
  };

  const getJapanesePronunciation = (question, option) => {
    const matchingVocab = getVocabularyEntryForOption(question, option);

    return (
      (question.questionType === 'kana-to-kanji' &&
      option === question.vocabMeta?.kanji
        ? question.vocabMeta.furigana
        : matchingVocab?.furigana) ??
      option.match(/（([^）]+)）/)?.[1] ??
      option
    );
  };

  const handleSelectOption = (optionIdx) => {
    const currentQ = quizQuestions[currentIndex];
    const option = currentQ.options[optionIdx];
    const usesJapaneseAudio = shouldSpeakJapaneseAnswer(currentQ, option);
    if (isAnswerConfirmed) {
      if (usesJapaneseAudio) {
        setSpeechError('');
        speakJapanese(getJapanesePronunciation(currentQ, option));
      }
      return;
    }

    const confirmAnswer = () => {
      const isCorrect = optionIdx === currentQ.answer;
      setIsAnswerConfirmed(true);
      setSpeechError('');
      setAnswersLog((prev) => [
        ...prev,
        { question: currentQ, selected: optionIdx, isCorrect }
      ]);
    };

    if (selectedOption === optionIdx) {
      confirmAnswer();
      return;
    }

    setSelectedOption(optionIdx);
    setSpeechError('');

    if (!usesJapaneseAudio || !isVoiceEnabled) return;

    speakJapanese(getJapanesePronunciation(currentQ, option));
  };

  const handleNext = () => {
    if (currentIndex + 1 < quizQuestions.length) {
      setCurrentIndex((i) => i + 1);
      setSelectedOption(null);
      setIsAnswerConfirmed(false);
      setSpeechError('');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } else {
      setView('results');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const currentQ = quizQuestions[currentIndex];
  const questionHasJapanese = currentQ && containsJapaneseText(currentQ.question);
  const questionPronunciation = getQuestionPronunciation(currentQ);
  const selectedVocabEntry =
    selectedOption === null
      ? undefined
      : getVocabularyEntryForOption(currentQ, currentQ?.options[selectedOption]);
  const currentQuestionHasJapaneseAudio =
    currentQ?.options.some((option) => shouldSpeakJapaneseAnswer(currentQ, option)) ?? false;
  const handleSpeakQuestion = () => {
    setSpeechError('');
    speakJapanese(questionPronunciation);
  };

  useEffect(() => {
    if (view === 'quiz' && voiceMode === 'auto-question' && questionHasJapanese) {
      setSpeechError('');
      speakJapanese(questionPronunciation);
    }
  }, [view, voiceMode, currentIndex, quizQuestions, questionHasJapanese, questionPronunciation]);

  const nextVoiceMode =
    voiceMode === 'auto-question' ? 'on' : voiceMode === 'on' ? 'off' : 'auto-question';
  const voiceModeTitle = `${VOICE_MODE_LABELS[voiceMode]}. Click to switch to ${VOICE_MODE_LABELS[nextVoiceMode].toLowerCase()}. On iPhone, turn off Silent Mode to hear browser audio.`;

  return (
    <div
      className="min-h-screen bg-slate-50 text-slate-800 flex flex-col pb-24 sm:pb-12"
      style={{ fontFamily: "'Noto Sans JP', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif" }}
    >
      {/* Compact Sticky Header */}
      <header className="sticky top-0 z-30 bg-white border-b border-slate-200">
        <div className="max-w-2xl mx-auto px-4 h-16 flex items-center justify-between gap-2">
          <button
            onClick={() => setView('topics')}
            className="flex items-center gap-2.5 text-left active:opacity-75 transition-opacity"
          >
            <div className="w-9 h-9 rounded-xl bg-indigo-600 text-white flex items-center justify-center font-bold text-lg">
              あ
            </div>
            <div>
              <h1 className="text-base font-bold leading-tight text-slate-900">
                N5 Kana &amp; Quiz
              </h1>
            </div>
          </button>

          <div className="flex items-center gap-2">
            <button
              onClick={() => setShowRomaji((v) => !v)}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold border transition-all active:scale-95 ${
                showRomaji
                  ? 'bg-indigo-50 border-indigo-200 text-indigo-700'
                  : 'bg-white border-slate-200 text-slate-500'
              }`}
              title="Toggle Romaji Hints"
            >
              {showRomaji ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
              <span className="hidden xs:inline">Romaji</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setVoiceMode(nextVoiceMode);
                setSpeechError('');
              }}
              aria-label={voiceModeTitle}
              className={`relative flex items-center gap-1.5 p-2 rounded-full border transition-colors ${
                isVoiceEnabled
                  ? 'bg-indigo-50 border-indigo-200 text-indigo-700'
                  : 'bg-white border-slate-200 text-slate-500 hover:bg-slate-50'
              }`}
              title={voiceModeTitle}
            >
              {isVoiceEnabled ? (
                <Volume2 className="w-4 h-4" />
              ) : (
                <VolumeX className="w-4 h-4" />
              )}
              <span className="text-xs font-semibold">Sound</span>
              {voiceMode === 'auto-question' && (
                <span className="absolute -right-0.5 -top-0.5 rounded-full bg-indigo-600 px-1 text-[8px] font-bold leading-3 text-white">
                  Q
                </span>
              )}
            </button>
            <div
              role="group"
              aria-label="Voice speed"
              className="flex items-center rounded-full border border-slate-200 bg-white p-0.5"
              title="Voice speed"
            >
              {VOICE_RATES.map((rate) => (
                <button
                  key={rate}
                  type="button"
                  onClick={() => {
                    if (voiceRate !== rate && view === 'quiz' && isVoiceEnabled) {
                      setSpeechError('');
                      speakJapanese(questionPronunciation, rate);
                    }
                    setVoiceRate(rate);
                  }}
                  aria-label={`Set voice speed to ${rate}x`}
                  aria-pressed={voiceRate === rate}
                  title="Changing speed replays the current question"
                  className={`rounded-full px-2 py-1 text-[11px] font-semibold transition-colors ${
                    voiceRate === rate
                      ? 'bg-indigo-600 text-white'
                      : 'text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  {rate}x
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => setIsDarkMode((current) => !current)}
              aria-label={isDarkMode ? 'Switch to light mode' : 'Switch to dark mode'}
              aria-pressed={isDarkMode}
              className={`p-2 rounded-full border transition-colors ${
                isDarkMode
                  ? 'bg-slate-800 border-slate-700 text-amber-300'
                  : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
              }`}
              title={isDarkMode ? 'Switch to light mode' : 'Switch to dark mode'}
            >
              {isDarkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>
        </div>
      </header>

      {/* MAIN CONTENT */}
      <main className="flex-1 max-w-2xl w-full mx-auto px-4 pt-5">
        {/* ==================== VIEW: TOPICS DASHBOARD ==================== */}
        {view === 'topics' && (
          <div className="space-y-5">
            {/* Hero Card */}
            <div className="bg-gradient-to-br from-indigo-50/80 to-white border border-indigo-100 rounded-2xl p-5 text-slate-900 shadow-sm">
              <div className="flex flex-col gap-3">
                <div className="flex items-center gap-2">
                  <span className="inline-flex items-center text-xs font-semibold bg-indigo-100/70 px-2.5 py-1 rounded-full text-indigo-800">
                    Nihongo Ichiban N5
                  </span>
                </div>

                <div>
                  <h2 className="text-xl font-bold tracking-tight">Ready to practice?</h2>
                </div>

                {/* Quick Mode & Length Selector */}
                <div className="flex flex-wrap items-center gap-2 pt-0.5">
                  <div
                    className="inline-flex rounded-lg bg-slate-100 p-0.5 text-[11px] font-semibold"
                    aria-label="Question selection mode"
                  >
                    {[
                      { id: 'daily', label: 'Daily' },
                      { id: 'random', label: 'Random' }
                    ].map((mode) => (
                      <button
                        key={mode.id}
                        onClick={() => setPracticeMode(mode.id)}
                        aria-pressed={practiceMode === mode.id}
                        title={
                          mode.id === 'daily'
                            ? 'Use the same HKT-seeded questions for the day'
                            : 'Choose questions randomly each time'
                        }
                        className={`px-2.5 py-1 rounded-lg transition-all ${
                          practiceMode === mode.id
                            ? 'bg-white text-indigo-700 shadow-sm'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {mode.label}
                      </button>
                    ))}
                  </div>
                  {activeTab === 'Vocab' && (
                    <div className="inline-flex flex-wrap rounded-lg bg-slate-100 p-0.5 text-[11px] font-semibold">
                      {[
                        { id: 'kana-to-kanji', label: 'Kana → Kanji' },
                        { id: 'kanji-to-kana', label: 'Kanji → Kana' },
                        { id: 'en-to-jp', label: 'EN → JP' },
                        { id: 'jp-to-en', label: 'JP → EN' }
                      ].map((m) => (
                        <button
                          key={m.id}
                          onClick={() => setQuizMode(m.id)}
                          className={`px-2.5 py-1 rounded-lg transition-all ${
                            quizMode === m.id ? 'bg-white text-indigo-700 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          {m.label}
                        </button>
                      ))}
                    </div>
                  )}
                  <div className="inline-flex rounded-lg bg-slate-100 p-0.5 text-[11px] font-semibold">
                    {[5, 10, 15, 20, 50].map((len) => (
                      <button
                        key={len}
                        onClick={() => setQuizLength(len)}
                        className={`px-2.5 py-1 rounded-lg transition-all ${
                          quizLength === len ? 'bg-white text-indigo-700 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {len} Qs
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex items-center gap-2 pt-1">
                  <button
                    onClick={startMixedReview}
                    className="flex-1 flex items-center justify-center gap-2 bg-indigo-600 hover:bg-indigo-700 active:scale-[0.98] text-white font-semibold py-3 px-4 rounded-xl transition-all shadow-sm text-sm"
                  >
                    <Shuffle className="w-4 h-4" />
                    Quick Mixed ({quizLength})
                  </button>
                  <button
                    onClick={() => setView('browse')}
                    className="flex items-center justify-center gap-1.5 bg-white hover:bg-slate-50 border border-slate-200 active:scale-[0.98] text-slate-700 font-semibold py-3 px-3.5 rounded-xl transition-all text-sm"
                  >
                    <List className="w-4 h-4" />
                    Browse
                  </button>
                </div>
              </div>
            </div>

            {/* Category Filter Tabs */}
            <div className="flex items-center gap-2 overflow-x-auto pb-1">
              {[
                { id: 'N5 Pilot', label: 'N5 Pilot' },
                { id: 'Grammar', label: 'Grammar' },
                { id: 'Vocab', label: 'Learn Vocab' },
              ].map(({ id: tab, label }) => {
                const isActive = activeTab === tab;
                const count = topicCards.filter(
                  (topic) => topic.category === tab && !topic.isCustom
                ).length;

                return (
                  <button
                    key={tab}
                    onClick={() => setActiveTab(tab)}
                    className={`shrink-0 flex items-center gap-1.5 px-4 py-2 rounded-full text-sm font-semibold transition-all active:scale-95 ${
                      isActive
                        ? 'bg-indigo-700 text-white shadow-sm'
                        : 'bg-white text-slate-600 border border-slate-200 hover:border-slate-300'
                    }`}
                  >
                    <span>{label}</span>
                    <span
                      className={`text-[11px] px-1.5 py-0.5 rounded-full ${
                        isActive ? 'bg-white/15 text-white' : 'bg-slate-100 text-slate-500'
                      }`}
                    >
                      {count}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Topic Cards Grid */}
            {filteredTopics.length === 0 ? (
              <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center">
                <FileSpreadsheet className="w-10 h-10 text-stone-300 mx-auto mb-3" />
                <h3 className="font-bold text-slate-800">No custom topics yet</h3>
                <p className="text-sm text-stone-500 mt-1">
                  Custom topics saved on this device will appear here.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {filteredTopics.map((item) => {
                  const isVocab = item.category === 'Vocab';

                  return (
                    <button
                      key={item.key}
                      onClick={() =>
                        item.vocabEntries
                          ? startVocabQuiz(item.topic, item.vocabEntries)
                          : startStaticQuiz(
                              item.topic,
                              item.questions,
                              item.shuffleOptions,
                              ['N5 Pilot', 'Grammar'].includes(item.category)
                                ? quizLength
                                : undefined
                            )
                      }
                      className="group bg-white border border-slate-200 hover:border-indigo-300 rounded-xl p-4 text-left transition-all hover:shadow-sm flex flex-col gap-3"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div
                          className={`inline-flex items-center gap-1.5 text-[11px] font-semibold px-2.5 py-1 rounded-full ${
                            isVocab
                              ? 'bg-rose-50 text-rose-700'
                              : 'bg-indigo-50 text-indigo-700'
                          }`}
                        >
                          {isVocab ? (
                            <Languages className="w-3 h-3" />
                          ) : (
                            <BookOpen className="w-3 h-3" />
                          )}
                          {item.isCustom ? `Custom • ${item.category}` : item.category}
                        </div>

                      </div>

                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <h3 className="font-semibold text-slate-900 text-base">
                            {item.topic}
                          </h3>
                          <p className="text-xs text-stone-500 mt-0.5">{item.subtitle}</p>
                        </div>
                        <div className="w-8 h-8 rounded-full bg-slate-50 group-hover:bg-indigo-50 flex items-center justify-center text-slate-500 group-hover:text-indigo-600 transition-colors shrink-0">
                          <ChevronRight className="w-4 h-4" />
                        </div>
                      </div>

                    </button>
                  );
                })}
              </div>
            )}

          </div>
        )}

        {/* ==================== VIEW: BROWSE VOCABULARY ==================== */}
        {view === 'browse' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-xl font-bold text-slate-900">Browse N5 Vocab</h2>
                <p className="text-xs text-stone-500 mt-0.5">
                  Showing {filteredBrowseVocab.length} of {N5_VOCAB_LIST.length} words, grouped by category
                </p>
              </div>
              <button
                onClick={() => setView('topics')}
                className="text-xs font-semibold text-indigo-700 bg-indigo-50 px-3 py-1.5 rounded-md"
              >
                Back
              </button>
            </div>

            {speechError && (
              <p className="text-sm text-red-600" role="status">
                {speechError}
              </p>
            )}

            {/* Search Input */}
            <div className="relative">
              <Search className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search kanji, kana, romaji, or English..."
                className="w-full pl-10 pr-4 py-3 rounded-xl bg-white border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-400"
              />
            </div>

            {/* Category Chips */}
            <div className="flex items-center gap-2 overflow-x-auto pb-1">
              {['All', ...vocabCategories].map((category) => (
                <button
                  key={category}
                  onClick={() => setBrowseCategory(category)}
                  className={`shrink-0 px-3.5 py-1.5 rounded-full text-xs font-semibold transition-all ${
                    browseCategory === category
                      ? 'bg-indigo-700 text-white'
                      : 'bg-white border border-slate-200 text-slate-600'
                  }`}
                >
                  {category}
                </button>
              ))}
            </div>

            {/* Vocab List Groups */}
            <div className="space-y-6">
              {groupedBrowseVocab.map(({ category, wordCount, sections }) => (
                <section key={category} className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-semibold text-slate-800">{category}</h3>
                    <span className="text-xs text-stone-500">{wordCount} words</span>
                  </div>
                  {sections.map(({ title, words }) => (
                    <div key={title || category} className="space-y-2">
                      {title && (
                        <h4 className="text-xs font-bold uppercase tracking-wide text-indigo-700">
                          {title}
                        </h4>
                      )}
                      {words.map((v, idx) => (
                        <button
                          type="button"
                          key={`${v.romaji}-${idx}`}
                          onClick={() => {
                            setSpeechError('');
                            speakJapanese(v.furigana);
                          }}
                          aria-label={
                            isVoiceEnabled
                              ? `Play pronunciation for ${v.kanji} (${v.furigana})`
                              : 'Voice is off. Turn voice on to hear this pronunciation.'
                          }
                          title={isVoiceEnabled ? 'Play pronunciation' : 'Voice is off'}
                          className="w-full bg-white border border-slate-200 hover:border-indigo-300 hover:bg-indigo-50 rounded-xl px-4 py-3 flex items-center justify-between gap-3 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
                        >
                          <div className="min-w-0">
                            <div className="flex items-baseline gap-2 flex-wrap">
                              <span className="text-lg font-bold text-slate-900">{v.kanji}</span>
                              {v.kanji !== v.furigana && (
                                <span className="text-xs font-medium text-indigo-700">{v.furigana}</span>
                              )}
                            </div>
                            {showRomaji && (
                              <p className="text-[11px] font-medium text-stone-400">{v.romaji}</p>
                            )}
                          </div>
                          <div className="text-right shrink-0 max-w-[50%]">
                            <p className="text-sm font-semibold text-slate-700">{v.meaning}</p>
                            <span className="text-[10px] font-bold text-stone-400">{v.row}</span>
                          </div>
                          {isVoiceEnabled ? (
                            <Volume2 className="w-4 h-4 shrink-0 text-indigo-600" aria-hidden="true" />
                          ) : (
                            <VolumeX className="w-4 h-4 shrink-0 text-slate-400" aria-hidden="true" />
                          )}
                        </button>
                      ))}
                    </div>
                  ))}
                </section>
              ))}
            </div>
          </div>
        )}

        {view === 'howto' && (
          <div className="space-y-5">
            <div>
              <h2 className="text-xl font-bold text-slate-900">How to</h2>
              <p className="mt-1 text-sm text-stone-500">
                Get started, hear pronunciation, and choose a practice rhythm.
              </p>
            </div>

            <section className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3">
              <h3 className="font-bold text-slate-900">Hear pronunciation on iPhone</h3>
              <p className="text-sm leading-relaxed text-slate-700">
                If you can’t hear the pronunciation, check that your media volume is turned
                up. If your iPhone is still in Silent Mode, temporarily turn it off and try
                again.
              </p>
            </section>

            <section className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3">
              <h3 className="font-bold text-slate-900">New to Japanese?</h3>
              <p className="text-sm leading-relaxed text-slate-700">
                If you’re starting from scratch, learn hiragana and katakana with the MARU
                Japanese app first, then come back here to practice.
              </p>
            </section>

            <section className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3">
              <h3 className="font-bold text-slate-900">Add to Home Screen on iPhone</h3>
              <ol className="list-decimal space-y-2 pl-5 text-sm leading-relaxed text-slate-700">
                <li>Open this page in Safari.</li>
                <li>Tap the Share button (the square with an arrow pointing up).</li>
                <li>Scroll down and tap <strong>Add to Home Screen</strong>.</li>
                <li>
                  If <strong>Open as Web App</strong> is shown, turn it on, then tap{' '}
                  <strong>Add</strong>.
                </li>
              </ol>
              <p className="text-xs leading-relaxed text-stone-500">
                The app icon will appear on your Home Screen. Open it from there for a
                standalone app-style window.
              </p>
            </section>

            <section className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3">
              <h3 className="font-bold text-slate-900">Choose a practice mode</h3>
              <div className="space-y-3 text-sm leading-relaxed text-slate-700">
                <div>
                  <h4 className="font-semibold text-indigo-700">Daily — build a habit</h4>
                  <p>
                    Questions stay consistent for the day and change at midnight Hong Kong
                    time (HKT). Start a new quiz after midnight to get the new daily set.
                  </p>
                </div>
                <div>
                  <h4 className="font-semibold text-indigo-700">Random — prepare for JLPT</h4>
                  <p>
                    Get a fresh random selection and order each time you start a quiz. Use
                    it for varied review before your JLPT test.
                  </p>
                </div>
              </div>
            </section>
          </div>
        )}

        {/* ==================== VIEW: ACTIVE QUIZ ==================== */}
        {view === 'quiz' && currentQ && (
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-3">
              <button
                onClick={() => setView('topics')}
                className="flex items-center gap-1.5 text-sm font-semibold text-stone-600 hover:text-slate-900 py-1 pr-2 active:opacity-70"
              >
                <ArrowLeft className="w-4 h-4" />
                Topics
              </button>
              <span className="text-xs font-bold text-stone-500 truncate">{quizTitle}</span>
              <span className="text-xs font-semibold text-indigo-700 bg-indigo-50 px-2.5 py-1 rounded-md shrink-0">
                {currentIndex + 1} / {quizQuestions.length}
              </span>
            </div>

            <div className="w-full h-2 bg-stone-200/80 rounded-full overflow-hidden">
              <div
                className="h-full bg-indigo-600 rounded-full transition-all duration-300 ease-out"
                style={{
                  width: `${((currentIndex + (isAnswerConfirmed ? 1 : 0)) / quizQuestions.length) * 100}%`
                }}
              />
            </div>

            <div
              role={questionHasJapanese ? 'button' : undefined}
              tabIndex={questionHasJapanese ? 0 : undefined}
              aria-label={
                questionHasJapanese
                  ? isVoiceEnabled
                    ? `Play pronunciation for ${currentQ.question}`
                    : 'Voice is off'
                  : undefined
              }
              aria-disabled={questionHasJapanese ? !isVoiceEnabled : undefined}
              title={
                questionHasJapanese
                  ? isVoiceEnabled
                    ? 'Play question pronunciation'
                    : 'Voice is off'
                  : undefined
              }
              onClick={questionHasJapanese ? handleSpeakQuestion : undefined}
              onKeyDown={
                questionHasJapanese
                  ? (event) => {
                      if (
                        !event.repeat &&
                        (event.key === 'Enter' || event.key === ' ')
                      ) {
                        event.preventDefault();
                        handleSpeakQuestion();
                      }
                    }
                  : undefined
              }
              className={`bg-white border border-slate-200 rounded-2xl p-6 text-center space-y-3 shadow-sm ${
                questionHasJapanese
                  ? 'cursor-pointer hover:border-indigo-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500'
                  : ''
              }`}
            >
              <div className="flex items-center justify-center gap-2">
                <h2 className="text-2xl sm:text-3xl font-bold text-slate-900 leading-relaxed pt-1 break-words">
                  {currentQ.question}
                </h2>
                {questionHasJapanese && (
                <span className="p-2 shrink-0" aria-hidden="true">
                    {isVoiceEnabled ? (
                      <Volume2 className="w-5 h-5" />
                    ) : (
                      <VolumeX className="w-5 h-5" />
                    )}
                  </span>
                )}
              </div>

              {currentQ.subtitleHint && (
                <p className="text-base font-medium text-stone-500">
                  {currentQ.subtitleHint}
                </p>
              )}

              {showRomaji && currentQ.romaji && (
                <p className="text-sm font-medium text-indigo-700 tracking-wide">
                  {currentQ.romaji}
                </p>
              )}
              {speechError && (isAnswerConfirmed || !currentQuestionHasJapaneseAudio) && (
                <p className="text-sm text-red-600" role="status">
                  {speechError}
                </p>
              )}
            </div>

            <div className="grid grid-cols-1 gap-2.5">
              {currentQ.options.map((opt, idx) => {
                const isSelected = selectedOption === idx;
                const isCorrect = idx === currentQ.answer;
                const hasAnswered = isAnswerConfirmed;
                const optionUsesJapaneseAudio = shouldSpeakJapaneseAnswer(currentQ, opt);

                let btnStyle =
                  'bg-white border-slate-200 text-slate-800 hover:border-indigo-300 hover:bg-slate-50 active:scale-[0.99]';
                let badgeStyle = 'bg-stone-100 text-stone-600';

                if (hasAnswered) {
                  if (isCorrect) {
                    btnStyle = 'bg-emerald-50 border-emerald-500 text-emerald-900 ring-1 ring-emerald-500';
                    badgeStyle = 'bg-emerald-500 text-white';
                  } else if (isSelected && !isCorrect) {
                    btnStyle = 'bg-red-50 border-red-400 text-red-900 ring-1 ring-red-400';
                    badgeStyle = 'bg-red-500 text-white';
                  } else {
                    btnStyle = 'bg-slate-50 border-slate-200 text-slate-500';
                    badgeStyle = 'bg-slate-200 text-slate-500';
                  }
                } else if (isSelected) {
                  btnStyle = 'bg-indigo-50 border-indigo-400 text-indigo-700 ring-1 ring-indigo-300';
                  badgeStyle = 'bg-indigo-600 text-white';
                }

                return (
                  <button
                    key={idx}
                    disabled={hasAnswered && !optionUsesJapaneseAudio}
                    onClick={() => handleSelectOption(idx)}
                    onBlur={(event) => {
                      if (!hasAnswered && isSelected && event.relatedTarget) {
                        setSelectedOption(null);
                        setSpeechError('');
                      }
                    }}
                    aria-label={
                      hasAnswered && optionUsesJapaneseAudio
                        ? isVoiceEnabled
                          ? `Replay pronunciation for ${opt}`
                          : 'Voice is off'
                        : undefined
                    }
                    title={
                      hasAnswered && optionUsesJapaneseAudio
                        ? isVoiceEnabled
                          ? 'Replay pronunciation'
                          : 'Voice is off'
                        : undefined
                    }
                    className={`w-full min-h-[58px] px-4 py-3.5 rounded-xl border text-left flex items-center justify-between gap-3 transition-colors ${btnStyle}`}
                  >
                    <div className="flex items-center gap-3.5 min-w-0">
                      <span
                        className={`w-7 h-7 rounded-lg text-xs font-bold flex items-center justify-center shrink-0 transition-colors ${badgeStyle}`}
                      >
                        {idx + 1}
                      </span>
                      <span className="font-semibold text-base leading-snug break-words">
                        {opt}
                      </span>
                    </div>

                    {((!hasAnswered && isSelected) || hasAnswered) && optionUsesJapaneseAudio &&
                      (isVoiceEnabled ? (
                        <Volume2 className="w-5 h-5 text-indigo-600 shrink-0" />
                      ) : (
                        <VolumeX className="w-5 h-5 text-slate-400 shrink-0" />
                      ))}
                  </button>
                );
              })}
            </div>

            {!isAnswerConfirmed && (
              <p className="text-center text-sm text-indigo-700" role="status">
                {speechError ||
                  (selectedOption === null
                    ? isVoiceEnabled && currentQuestionHasJapaneseAudio
                      ? 'Tap a Japanese choice to hear its pronunciation, then tap it again to confirm. If there is no sound on iPhone, turn off Silent Mode.'
                      : 'Tap a choice to select it, then tap it again to confirm.'
                    : 'Tap the selected choice again to confirm your answer.')}
              </p>
            )}

            {isAnswerConfirmed && (
              <div
                className={`rounded-2xl p-5 border space-y-3 ${
                  selectedOption === currentQ.answer
                    ? 'bg-emerald-50/70 border-emerald-200'
                    : 'bg-red-50/70 border-red-200'
                }`}
              >
                <div className="flex items-center gap-2">
                  {selectedOption === currentQ.answer ? (
                    <>
                      <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
                      <span className="font-semibold text-emerald-800 text-base">
                        Correct! せいかい！
                      </span>
                    </>
                  ) : (
                    <>
                      <XCircle className="w-5 h-5 text-red-600 shrink-0" />
                      <span className="font-semibold text-red-800 text-base">
                        Not quite — Answer: {currentQ.options[currentQ.answer]}
                      </span>
                    </>
                  )}
                </div>

                {currentQ.vocabMeta ? (
                  <div
                    className={`grid gap-3 ${
                      selectedOption !== currentQ.answer ? 'sm:grid-cols-2' : ''
                    }`}
                  >
                    {selectedOption !== currentQ.answer && (
                      <VocabularyAnswerCard
                        entry={selectedVocabEntry}
                        label="Your answer"
                        option={currentQ.options[selectedOption]}
                        isCorrect={false}
                      />
                    )}
                    <VocabularyAnswerCard
                      entry={currentQ.vocabMeta}
                      label="Correct answer"
                      option={currentQ.options[currentQ.answer]}
                      isCorrect
                    />
                  </div>
                ) : (
                  <p className="text-sm text-slate-700 leading-relaxed">{currentQ.explanation}</p>
                )}

                <button
                  ref={nextQuestionButtonRef}
                  onClick={handleNext}
                  className="w-full mt-2 flex items-center justify-center gap-2 bg-indigo-600 hover:bg-indigo-700 active:scale-[0.98] text-white font-semibold py-3.5 rounded-xl transition-colors shadow-sm text-sm"
                >
                  {currentIndex + 1 < quizQuestions.length ? (
                    <>
                      Next Question
                      <ArrowRight className="w-4 h-4" />
                    </>
                  ) : (
                    <>
                      See Results
                      <ArrowRight className="w-4 h-4" />
                    </>
                  )}
                </button>
              </div>
            )}
          </div>
        )}

        {/* ==================== VIEW: RESULTS SUMMARY ==================== */}
        {view === 'results' && (
          <div className="space-y-5">
            <div className="bg-white border border-slate-200 rounded-2xl p-6 text-center space-y-4 shadow-sm">
              <div className="w-12 h-12 rounded-xl mx-auto flex items-center justify-center bg-indigo-50 text-indigo-700">
                <BookOpen className="w-8 h-8" />
              </div>

              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-stone-400">
                  Practice complete
                </p>
                <h2 className="text-xl font-extrabold text-slate-900 mt-1">{quizTitle}</h2>
              </div>

              <div className="flex items-center gap-2.5 pt-2">
                <button
                  onClick={retryQuiz}
                  className="flex-1 flex items-center justify-center gap-2 bg-indigo-600 hover:bg-indigo-700 active:scale-[0.98] text-white font-semibold py-3 px-4 rounded-xl text-sm transition-colors shadow-sm"
                >
                  <RotateCcw className="w-4 h-4" />
                  Try Again
                </button>
                <button
                  onClick={() => setView('topics')}
                  className="flex-1 flex items-center justify-center gap-2 bg-slate-100 hover:bg-slate-200 active:scale-[0.98] text-slate-800 font-semibold py-3 px-4 rounded-xl text-sm transition-colors"
                >
                  <Layers className="w-4 h-4" />
                  All Topics
                </button>
              </div>
            </div>

            {answersLog.some((a) => !a.isCorrect) ? (
              <div className="space-y-3">
                <h3 className="text-sm font-bold text-slate-700 px-1">Review these questions</h3>
                {answersLog
                  .filter((a) => !a.isCorrect)
                  .map((entry, idx) => (
                    <div
                      key={idx}
                      className="bg-white border border-slate-200 rounded-xl p-4 space-y-2"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <p className="font-bold text-lg text-slate-900">
                          {entry.question.question}
                        </p>
                        <span className="text-[11px] font-semibold bg-slate-100 text-slate-600 px-2 py-0.5 rounded-md shrink-0">
                          {entry.question.topic}
                        </span>
                      </div>
                      <div className="text-xs space-y-1">
                        <p className="text-red-600 font-medium">
                          Your answer: {entry.question.options[entry.selected]}
                        </p>
                        <p className="text-emerald-700 font-semibold">
                          Correct answer: {entry.question.options[entry.question.answer]}
                        </p>
                      </div>
                      <p className="text-xs text-stone-600 leading-relaxed pt-1 border-t border-stone-100">
                        {entry.question.explanation}
                      </p>
                    </div>
                  ))}
              </div>
            ) : null}
          </div>
        )}

      </main>

      {/* Mobile-First Bottom Navigation Bar */}
      <nav
        aria-label="Main navigation"
        className="fixed bottom-0 left-0 right-0 z-30 bg-white/95 backdrop-blur-md border-t border-stone-200 sm:hidden"
      >
        <div className="max-w-md mx-auto flex items-center justify-around h-16 px-2">
          <button
            type="button"
            onClick={() => setView('topics')}
            aria-current={view === 'topics' || view === 'quiz' || view === 'results' ? 'page' : undefined}
            className={`flex flex-col items-center justify-center gap-1 w-20 py-1.5 rounded-xl transition-colors ${
              view === 'topics' || view === 'quiz' || view === 'results'
                ? 'text-indigo-700'
                : 'text-slate-400'
            }`}
          >
            <BookOpen className="w-5 h-5" />
            <span className="text-[11px] font-bold">Topics</span>
          </button>

          <button
            type="button"
            onClick={() => setView('browse')}
            aria-current={view === 'browse' ? 'page' : undefined}
            className={`flex flex-col items-center justify-center gap-1 w-20 py-1.5 rounded-xl transition-colors ${
              view === 'browse' ? 'text-indigo-700' : 'text-slate-400'
            }`}
          >
            <List className="w-5 h-5" />
            <span className="text-[11px] font-bold">Browse</span>
          </button>

          <button
            type="button"
            onClick={() => setView('howto')}
            aria-current={view === 'howto' ? 'page' : undefined}
            className={`flex flex-col items-center justify-center gap-1 w-20 py-1.5 rounded-xl transition-colors ${
              view === 'howto' ? 'text-indigo-700' : 'text-slate-400'
            }`}
          >
            <Info className="w-5 h-5" />
            <span className="text-[11px] font-bold">How to</span>
          </button>

        </div>
      </nav>
    </div>
  );
}