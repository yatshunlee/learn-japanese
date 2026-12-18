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
  FileSpreadsheet,
  Shuffle,
  ChevronRight,
  Layers,
  Search,
  List
} from 'lucide-react';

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

// Curated hiragana pool for synthesizing plausible fallback distractors
const HIRAGANA_POOL = [
  'あ', 'い', 'う', 'え', 'お',
  'か', 'き', 'く', 'け', 'こ',
  'さ', 'し', 'す', 'せ', 'そ',
  'た', 'ち', 'つ', 'て', 'と',
  'な', 'に', 'ぬ', 'ね', 'の',
  'は', 'ひ', 'ふ', 'へ', 'ほ',
  'ま', 'み', 'む', 'め', 'も',
  'や', 'ゆ', 'よ',
  'ら', 'り', 'る', 'れ', 'ろ',
  'わ', 'ん',
  'が', 'ぎ', 'ぐ', 'げ', 'ご',
  'ざ', 'じ', 'ず', 'ぜ', 'ぞ',
  'だ', 'で', 'ど',
  'ば', 'び', 'ぶ', 'べ', 'ぼ',
  'ぱ', 'ぴ', 'ぷ', 'ぺ', 'ぽ'
];

// Synthesize a furigana distractor preserving the first and last characters
function makeFakeFurigana(targetFurigana, seenSet, random) {
  const firstChar = targetFurigana.slice(0, 1);
  const endingChar = targetFurigana.slice(-1);
  const targetLen = Math.max(3, targetFurigana.length);

  for (let attempt = 0; ; attempt += 1) {
    const candidateLen = targetLen + Math.floor(attempt / 25);
    let middle = '';
    for (let k = 0; k < candidateLen - 2; k += 1) {
      middle += HIRAGANA_POOL[Math.floor(random() * HIRAGANA_POOL.length)];
    }
    const candidate = firstChar + middle + endingChar;
    if (!seenSet.has(candidate)) {
      return candidate;
    }
  }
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
      const types = hasKanji ? ['jp-to-en', 'en-to-jp', 'kanji-to-kana'] : ['jp-to-en', 'en-to-jp'];
      qType = types[i % types.length];
    } else if (mode === 'kanji-to-kana' && !hasKanji) {
      qType = 'jp-to-en';
    }

    const displayJP = hasKanji ? `${entry.kanji}（${entry.furigana}）` : entry.furigana;

    // Build plausible distractor pool ensuring no duplicate meanings or furigana readings
    const isKanjiToKana = qType === 'kanji-to-kana';
    const isJpToEn = qType === 'jp-to-en';

    const distractors = [];
    const seenFurigana = new Set([entry.furigana]);
    const seenMeaning = new Set([entry.meaning]);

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

      for (const candidate of sameBoundaryPool) {
        if (distractors.length >= 3) break;
        if (!seenFurigana.has(candidate.furigana)) {
          seenFurigana.add(candidate.furigana);
          distractors.push(candidate);
        }
      }

      // Priority 2: Synthesize furigana with the same first and last characters
      while (distractors.length < 3) {
        const fakeReading = makeFakeFurigana(entry.furigana, seenFurigana, random);
        seenFurigana.add(fakeReading);
        distractors.push({
          kanji: '',
          furigana: fakeReading,
          romaji: '',
          meaning: '',
          row: entry.row,
          isSynthetic: true
        });
      }
    } else {
      const sameRowPool = allVocabPool.filter(
        (v) =>
          v.meaning !== entry.meaning &&
          v.furigana !== entry.furigana &&
          v.row === entry.row
      );
      const fallbackPool = allVocabPool.filter(
        (v) => v.meaning !== entry.meaning && v.furigana !== entry.furigana
      );
      const sourcePool = sameRowPool.length >= 3 ? sameRowPool : fallbackPool;
      const shuffledSource = [...sourcePool].sort(() => random() - 0.5);

      for (const candidate of shuffledSource) {
        if (distractors.length >= 3) break;
        if (!seenMeaning.has(candidate.meaning) && !seenFurigana.has(candidate.furigana)) {
          seenMeaning.add(candidate.meaning);
          seenFurigana.add(candidate.furigana);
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
  const [quizMode, setQuizMode] = useState('jp-to-en'); // 'jp-to-en' | 'en-to-jp' | 'mixed'
  const [quizLength, setQuizLength] = useState(10); // 5 | 10 | 15

  // Navigation: 'topics' | 'browse' | 'quiz' | 'results'
  const [view, setView] = useState('topics');
  const [activeTab, setActiveTab] = useState('N5 Pilot'); // 'N5 Pilot' | 'Grammar' | 'Vocab'
  const [N5_VOCAB_LIST, setN5VocabList] = useState([]);
  const [GRAMMAR_QUESTIONS, setGrammarQuestions] = useState([]);
  const [N5_PILOT_QUESTIONS, setN5PilotQuestions] = useState([]);
  const [dataLoading, setDataLoading] = useState({});
  const [dataError, setDataError] = useState('');
  const loadedDatasets = useRef({});

  const ensureDataset = (dataset) => {
    if (loadedDatasets.current[dataset]) return loadedDatasets.current[dataset];

    setDataLoading((current) => ({ ...current, [dataset]: true }));
    setDataError('');

    const loader = dataset === 'Vocab'
      ? import('./vocabularyData').then((module) => module.loadVocabularyList()).then((list) => {
          setN5VocabList(list);
          return list;
        })
      : dataset === 'Grammar'
        ? import('./grammarData').then((module) => module.loadGrammarQuestions()).then((list) => {
            setGrammarQuestions(list);
            return list;
          })
        : import('./n5PilotData').then((module) => module.loadN5PilotQuestions()).then((list) => {
            setN5PilotQuestions(list);
            return list;
          });

    loadedDatasets.current[dataset] = loader
      .catch((error) => {
        console.error(`Failed to load ${dataset} data`, error);
        setDataError(error instanceof Error ? error.message : `Failed to load ${dataset} data`);
        delete loadedDatasets.current[dataset];
        throw error;
      })
      .finally(() => {
        setDataLoading((current) => ({ ...current, [dataset]: false }));
      });

    return loadedDatasets.current[dataset];
  };

  // Browse search & filter state
  const [searchQuery, setSearchQuery] = useState('');
  const [browseCategory, setBrowseCategory] = useState('All');

  // Active quiz state
  const [quizTitle, setQuizTitle] = useState('');
  const [quizQuestions, setQuizQuestions] = useState([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [selectedOption, setSelectedOption] = useState(null);
  const [answersLog, setAnswersLog] = useState([]);
  const nextQuestionButtonRef = useRef(null);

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
    if (selectedOption !== null) {
      nextQuestionButtonRef.current?.scrollIntoView({
        behavior: 'smooth',
        block: 'center'
      });
    }
  }, [selectedOption]);

  useEffect(() => {
    if (activeTab !== 'Custom') {
      ensureDataset(activeTab).catch(() => {});
    }
  }, [activeTab]);

  useEffect(() => {
    if (view === 'browse') {
      ensureDataset('Vocab').catch(() => {});
    }
  }, [view]);

  const vocabCategories = useMemo(
    () => Array.from(new Set(N5_VOCAB_LIST.map((v) => v.category))),
    [N5_VOCAB_LIST]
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
      if (!pilotMap.has(q.topic)) pilotMap.set(q.topic, []);
      pilotMap.get(q.topic).push(q);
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
  }, [vocabCategories, customQuestions, GRAMMAR_QUESTIONS, N5_PILOT_QUESTIONS]);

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
  }, [searchQuery, browseCategory, N5_VOCAB_LIST]);

  const groupedBrowseVocab = useMemo(() => {
    const groups = new Map();
    filteredBrowseVocab.forEach((item) => {
      if (!groups.has(item.category)) groups.set(item.category, []);
      groups.get(item.category).push(item);
    });
    return Array.from(groups.entries());
  }, [filteredBrowseVocab]);

  // Start a quiz from a vocab list or static question list
  const startVocabQuiz = (title, entries) => {
    const random = createQuizRandom();
    // For Kanji → Kana mode, prefer entries that actually have kanji different from furigana
    const kanjiOnly = entries.filter((e) => e.kanji && e.kanji !== e.furigana);
    const pool =
      quizMode === 'kanji-to-kana' && kanjiOnly.length > 0 ? kanjiOnly : entries;
    const shuffled = [...pool].sort(() => random() - 0.5).slice(0, quizLength);
    const qs = generateVocabQuestions(shuffled, N5_VOCAB_LIST, quizMode, random);
    setQuizTitle(title);
    setQuizQuestions(qs);
    setCurrentIndex(0);
    setSelectedOption(null);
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
    setAnswersLog([]);
    setView('quiz');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const startMixedReview = async () => {
    if (activeTab === 'Vocab') {
      let entries = N5_VOCAB_LIST;
      try {
        entries = await ensureDataset('Vocab');
      } catch {
        return;
      }
      startVocabQuiz('Learn Vocab Quick Mix', entries);
      return;
    }

    const sampleQuestions = (questions, count, random) =>
      [...questions].sort(() => random() - 0.5).slice(0, count);

    if (activeTab === 'Grammar') {
      let entries = GRAMMAR_QUESTIONS;
      try {
        entries = await ensureDataset('Grammar');
      } catch {
        return;
      }
      startStaticQuiz(
        'Grammar Quick Mix',
        sampleQuestions(entries, quizLength, createQuizRandom()),
        true
      );
      return;
    }

    if (activeTab === 'N5 Pilot') {
      let entries = N5_PILOT_QUESTIONS;
      try {
        entries = await ensureDataset('N5 Pilot');
      } catch {
        return;
      }
      startStaticQuiz(
        'N5 Pilot Quick Mix',
        sampleQuestions(entries, quizLength, createQuizRandom()),
        true
      );
      return;
    }

    let [vocabEntries, grammarEntries, pilotEntries] =
      [N5_VOCAB_LIST, GRAMMAR_QUESTIONS, N5_PILOT_QUESTIONS];
    try {
      [vocabEntries, grammarEntries, pilotEntries] = await Promise.all([
        ensureDataset('Vocab'),
        ensureDataset('Grammar'),
        ensureDataset('N5 Pilot')
      ]);
    } catch {
      return;
    }

    const random = createQuizRandom();
    const grammarCount = Math.min(Math.floor(quizLength / 3), grammarEntries.length);
    const pilotCount = Math.min(Math.floor(quizLength / 3), pilotEntries.length);
    const vocabCount = quizLength - grammarCount - pilotCount;
    const sampleVocab = [...vocabEntries]
      .sort(() => random() - 0.5)
      .slice(0, vocabCount);
    const vocabQuestions = generateVocabQuestions(
      sampleVocab,
      vocabEntries,
      'jp-to-en',
      random
    );
    const grammarQuestions = sampleQuestions(grammarEntries, grammarCount, random);
    const pilotQuestions = sampleQuestions(pilotEntries, pilotCount, random);
    startStaticQuiz(
      'Mixed N5 Review',
      [...vocabQuestions, ...grammarQuestions, ...pilotQuestions],
      true
    );
  };

  const retryQuiz = () => {
    setCurrentIndex(0);
    setSelectedOption(null);
    setAnswersLog([]);
    setView('quiz');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSelectOption = (optionIdx) => {
    if (selectedOption !== null) return;
    const currentQ = quizQuestions[currentIndex];
    const isCorrect = optionIdx === currentQ.answer;

    setSelectedOption(optionIdx);
    setAnswersLog((prev) => [...prev, { question: currentQ, selected: optionIdx, isCorrect }]);
  };

  const handleNext = () => {
    if (currentIndex + 1 < quizQuestions.length) {
      setCurrentIndex((i) => i + 1);
      setSelectedOption(null);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } else {
      setView('results');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const currentQ = quizQuestions[currentIndex];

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
              <p className="text-[11px] font-medium text-stone-500 leading-tight">
                {N5_VOCAB_LIST.length} Vocab • {GRAMMAR_QUESTIONS.length} Grammar
              </p>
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
                  <p className="text-sm text-slate-600 mt-0.5">
                    {N5_VOCAB_LIST.length} N5 words across あ〜そ rows with dynamic distractors.
                  </p>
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
                        { id: 'jp-to-en', label: 'JP → EN' },
                        { id: 'en-to-jp', label: 'EN → JP' },
                        { id: 'kanji-to-kana', label: 'Kanji → Kana' },
                        { id: 'mixed', label: 'Mix' }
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
            {dataLoading[activeTab] && filteredTopics.length === 0 ? (
              <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center" role="status">
                <div className="w-8 h-8 border-2 border-indigo-200 border-t-indigo-600 rounded-full animate-spin mx-auto mb-3" />
                <p className="font-semibold text-slate-700">Loading {activeTab} questions...</p>
              </div>
            ) : dataError && !dataLoading[activeTab] ? (
              <div className="bg-white border border-red-200 rounded-2xl p-8 text-center">
                <h3 className="font-bold text-red-700">Could not load questions</h3>
                <p className="text-sm text-stone-500 mt-1">{dataError}</p>
                <button
                  onClick={() => ensureDataset(activeTab).catch(() => {})}
                  className="mt-4 bg-indigo-600 text-white font-semibold px-4 py-2 rounded-lg"
                >
                  Retry
                </button>
              </div>
            ) : filteredTopics.length === 0 ? (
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
                              item.category === 'N5 Pilot' ? quizLength : undefined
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
            {dataLoading.Vocab ? (
              <div className="bg-white border border-slate-200 rounded-xl p-6 text-center" role="status">
                <div className="w-7 h-7 border-2 border-indigo-200 border-t-indigo-600 rounded-full animate-spin mx-auto mb-2" />
                <p className="text-sm font-semibold text-slate-700">Loading vocabulary...</p>
              </div>
            ) : dataError ? (
              <div className="bg-white border border-red-200 rounded-xl p-6 text-center">
                <p className="text-sm font-semibold text-red-700">{dataError}</p>
                <button
                  onClick={() => ensureDataset('Vocab').catch(() => {})}
                  className="mt-3 bg-indigo-600 text-white font-semibold px-4 py-2 rounded-lg text-sm"
                >
                  Retry
                </button>
              </div>
            ) : (
              <>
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
              {groupedBrowseVocab.map(([category, words]) => (
                <section key={category} className="space-y-2">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-semibold text-slate-800">{category}</h3>
                    <span className="text-xs text-stone-500">{words.length} words</span>
                  </div>
                  {words.map((v, idx) => (
                    <div
                      key={`${v.romaji}-${idx}`}
                      className="bg-white border border-slate-200 rounded-xl px-4 py-3 flex items-center justify-between gap-3"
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
                    </div>
                  ))}
                </section>
              ))}
            </div>
              </>
            )}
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
                  width: `${((currentIndex + (selectedOption !== null ? 1 : 0)) / quizQuestions.length) * 100}%`
                }}
              />
            </div>

            <div className="bg-white border border-slate-200 rounded-2xl p-6 text-center space-y-3 shadow-sm">
              <h2 className="text-2xl sm:text-3xl font-bold text-slate-900 leading-relaxed pt-1 break-words">
                {currentQ.question}
              </h2>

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
            </div>

            <div className="grid grid-cols-1 gap-2.5">
              {currentQ.options.map((opt, idx) => {
                const isSelected = selectedOption === idx;
                const isCorrect = idx === currentQ.answer;
                const hasAnswered = selectedOption !== null;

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
                    btnStyle = 'bg-slate-50 border-slate-200 text-slate-400 opacity-75';
                    badgeStyle = 'bg-slate-200 text-slate-500';
                  }
                }

                return (
                  <button
                    key={idx}
                    disabled={hasAnswered}
                    onClick={() => handleSelectOption(idx)}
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

                    {hasAnswered && isCorrect && (
                      <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
                    )}
                    {hasAnswered && isSelected && !isCorrect && (
                      <XCircle className="w-5 h-5 text-red-500 shrink-0" />
                    )}
                  </button>
                );
              })}
            </div>

            {selectedOption !== null && (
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

                {currentQ.vocabMeta && (
                  <div className="bg-white rounded-xl p-3 text-xs grid grid-cols-2 sm:grid-cols-4 gap-2 border border-slate-200">
                    <div>
                      <span className="block text-[10px] font-bold text-stone-400 uppercase">Kanji</span>
                      <span className="font-bold text-slate-900">{currentQ.vocabMeta.kanji}</span>
                    </div>
                    <div>
                      <span className="block text-[10px] font-bold text-stone-400 uppercase">Furigana</span>
                      <span className="font-bold text-rose-700">{currentQ.vocabMeta.furigana}</span>
                    </div>
                    <div>
                      <span className="block text-[10px] font-bold text-stone-400 uppercase">Romaji</span>
                      <span className="font-medium text-indigo-700">{currentQ.vocabMeta.romaji}</span>
                    </div>
                    <div>
                      <span className="block text-[10px] font-bold text-stone-400 uppercase">Meaning</span>
                      <span className="font-semibold text-slate-700">{currentQ.vocabMeta.meaning}</span>
                    </div>
                  </div>
                )}

                <p className="text-sm text-slate-700 leading-relaxed">{currentQ.explanation}</p>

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
      <nav className="fixed bottom-0 left-0 right-0 z-30 bg-white/95 backdrop-blur-md border-t border-stone-200 sm:hidden">
        <div className="max-w-md mx-auto flex items-center justify-around h-16 px-2">
          <button
            onClick={() => setView('topics')}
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
            onClick={() => setView('browse')}
            className={`flex flex-col items-center justify-center gap-1 w-20 py-1.5 rounded-xl transition-colors ${
              view === 'browse' ? 'text-indigo-700' : 'text-slate-400'
            }`}
          >
            <List className="w-5 h-5" />
            <span className="text-[11px] font-bold">Browse</span>
          </button>

        </div>
      </nav>
    </div>
  );
}