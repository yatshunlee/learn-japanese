import React, { useState, useEffect, useMemo } from 'react';
import {
  BookOpen,
  Languages,
  CheckCircle2,
  XCircle,
  ArrowRight,
  ArrowLeft,
  RotateCcw,
  Sparkles,
  Flame,
  Trophy,
  Eye,
  EyeOff,
  FileSpreadsheet,
  Shuffle,
  ChevronRight,
  Layers,
  Search,
  ExternalLink,
  List
} from 'lucide-react';
import { grammarQuestions as GRAMMAR_QUESTIONS, vocabularyList as N5_VOCAB_LIST } from './data';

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

// Synthesize a plausible furigana distractor preserving the exact same ending character
function makeFakeFurigana(targetFurigana, seenSet) {
  const endingChar = targetFurigana.slice(-1);
  const targetLen = Math.max(2, targetFurigana.length);
  for (let attempt = 0; attempt < 25; attempt++) {
    let prefix = '';
    for (let k = 0; k < targetLen - 1; k++) {
      prefix += HIRAGANA_POOL[Math.floor(Math.random() * HIRAGANA_POOL.length)];
    }
    const candidate = prefix + endingChar;
    if (!seenSet.has(candidate)) {
      return candidate;
    }
  }
  return HIRAGANA_POOL[Math.floor(Math.random() * HIRAGANA_POOL.length)] + endingChar;
}

// ============================================================================
// DYNAMIC DISTRACTOR GENERATOR FOR NIHONGO ICHIBAN VOCAB
// ============================================================================
function generateVocabQuestions(vocabEntries, allVocabPool, mode = 'jp-to-en') {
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
      // Priority 1: Real N5 words with the exact same ending furigana character
      const endingChar = entry.furigana.slice(-1);
      const sameEndingPool = allVocabPool
        .filter(
          (v) =>
            v.furigana !== entry.furigana &&
            v.meaning !== entry.meaning &&
            v.furigana.slice(-1) === endingChar
        )
        .sort(() => Math.random() - 0.5);

      for (const candidate of sameEndingPool) {
        if (distractors.length >= 3) break;
        if (!seenFurigana.has(candidate.furigana)) {
          seenFurigana.add(candidate.furigana);
          distractors.push(candidate);
        }
      }

      // Priority 2 (fallback): Synthesize plausible furigana strings with the same ending
      while (distractors.length < 3) {
        const fakeReading = makeFakeFurigana(entry.furigana, seenFurigana);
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
      const shuffledSource = [...sourcePool].sort(() => Math.random() - 0.5);

      for (const candidate of shuffledSource) {
        if (distractors.length >= 3) break;
        if (!seenMeaning.has(candidate.meaning) && !seenFurigana.has(candidate.furigana)) {
          seenMeaning.add(candidate.meaning);
          seenFurigana.add(candidate.furigana);
          distractors.push(candidate);
        }
      }
    }

    const choices = [...distractors, entry].sort(() => Math.random() - 0.5);
    const answerIndex = choices.findIndex((c) => c === entry);

    if (isKanjiToKana) {
      return {
        id: `vocab-k2k-${entry.row}-${entry.romaji}-${i}-${Math.random().toString(36).slice(2, 5)}`,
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
      id: `vocab-${entry.row}-${entry.romaji}-${i}-${Math.random().toString(36).slice(2, 5)}`,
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

  const [progress, setProgress] = useState(() => {
    try {
      const saved = localStorage.getItem('n5_topic_progress');
      return saved ? JSON.parse(saved) : {};
    } catch {
      return {};
    }
  });

  const [streak, setStreak] = useState(() => {
    try {
      return parseInt(localStorage.getItem('n5_streak') || '0', 10);
    } catch {
      return 0;
    }
  });

  const [showRomaji, setShowRomaji] = useState(true);
  const [quizMode, setQuizMode] = useState('jp-to-en'); // 'jp-to-en' | 'en-to-jp' | 'mixed'
  const [quizLength, setQuizLength] = useState(10); // 10 | 15

  // Navigation: 'topics' | 'browse' | 'quiz' | 'results'
  const [view, setView] = useState('topics');
  const [activeTab, setActiveTab] = useState('All'); // 'All' | 'Vocab' | 'Grammar' | 'Custom'

  // Browse search & filter state
  const [searchQuery, setSearchQuery] = useState('');
  const [browseRow, setBrowseRow] = useState('All');

  // Active quiz state
  const [quizTitle, setQuizTitle] = useState('');
  const [quizKey, setQuizKey] = useState('');
  const [quizSourceVocab, setQuizSourceVocab] = useState(null); // for "Next Round"
  const [quizQuestions, setQuizQuestions] = useState([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [selectedOption, setSelectedOption] = useState(null);
  const [answersLog, setAnswersLog] = useState([]);

  useEffect(() => {
    try {
      localStorage.setItem('n5_custom_questions', JSON.stringify(customQuestions));
    } catch (e) {
      console.error('Failed to save custom questions', e);
    }
  }, [customQuestions]);

  useEffect(() => {
    try {
      localStorage.setItem('n5_topic_progress', JSON.stringify(progress));
    } catch (e) {
      console.error('Failed to save progress', e);
    }
  }, [progress]);

  useEffect(() => {
    try {
      localStorage.setItem('n5_streak', String(streak));
    } catch (e) {
      console.error('Failed to save streak', e);
    }
  }, [streak]);

  // Unique vocabulary rows
  const vocabRows = useMemo(() => {
    const set = new Set(N5_VOCAB_LIST.map((v) => v.row));
    return Array.from(set);
  }, []);

  // Build Topic Cards (Vocab rows + Grammar topics + Custom CSV topics)
  const topicCards = useMemo(() => {
    const cards = [];

    // 1. Vocab Row Decks
    vocabRows.forEach((rowName) => {
      const items = N5_VOCAB_LIST.filter((v) => v.row === rowName);
      cards.push({
        key: `Vocab::${rowName}`,
        category: 'Vocab',
        topic: `Row: ${rowName}`,
        subtitle: `${items.length} words • Nihongo Ichiban`,
        count: items.length,
        vocabEntries: items,
        isCustom: false
      });
    });

    // 2. Grammar Decks
    const gramMap = new Map();
    GRAMMAR_QUESTIONS.forEach((q) => {
      if (!gramMap.has(q.topic)) gramMap.set(q.topic, []);
      gramMap.get(q.topic).push(q);
    });
    gramMap.forEach((qs, topicName) => {
      cards.push({
        key: `Grammar::${topicName}`,
        category: 'Grammar',
        topic: topicName,
        subtitle: `${qs.length} questions`,
        count: qs.length,
        questions: qs,
        isCustom: false
      });
    });

    // 3. Custom CSV Decks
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
  }, [vocabRows, customQuestions]);

  const filteredTopics = useMemo(() => {
    if (activeTab === 'All') return topicCards;
    if (activeTab === 'Custom') return topicCards.filter((t) => t.isCustom);
    return topicCards.filter((t) => t.category === activeTab && !t.isCustom);
  }, [topicCards, activeTab]);

  // Filtered vocabulary for Browse view
  const filteredBrowseVocab = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return N5_VOCAB_LIST.filter((item) => {
      if (browseRow !== 'All' && item.row !== browseRow) return false;
      if (!q) return true;
      return (
        item.kanji.toLowerCase().includes(q) ||
        item.furigana.toLowerCase().includes(q) ||
        item.romaji.toLowerCase().includes(q) ||
        item.meaning.toLowerCase().includes(q)
      );
    });
  }, [searchQuery, browseRow]);

  const totalMastered = useMemo(
    () => Object.values(progress).filter((p) => p.bestScore >= 80).length,
    [progress]
  );

  // Start a quiz from a vocab list or static question list
  const startVocabQuiz = (title, key, entries) => {
    // For Kanji → Kana mode, prefer entries that actually have kanji different from furigana
    const kanjiOnly = entries.filter((e) => e.kanji && e.kanji !== e.furigana);
    const pool =
      quizMode === 'kanji-to-kana' && kanjiOnly.length > 0 ? kanjiOnly : entries;
    const shuffled = [...pool].sort(() => Math.random() - 0.5).slice(0, quizLength);
    const qs = generateVocabQuestions(shuffled, N5_VOCAB_LIST, quizMode);
    setQuizTitle(title);
    setQuizKey(key);
    setQuizSourceVocab(entries);
    setQuizQuestions(qs);
    setCurrentIndex(0);
    setSelectedOption(null);
    setAnswersLog([]);
    setView('quiz');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const startStaticQuiz = (title, key, questionsList, shuffle = false) => {
    const deck = shuffle
      ? [...questionsList].sort(() => Math.random() - 0.5)
      : [...questionsList];
    setQuizTitle(title);
    setQuizKey(key);
    setQuizSourceVocab(null);
    setQuizQuestions(deck);
    setCurrentIndex(0);
    setSelectedOption(null);
    setAnswersLog([]);
    setView('quiz');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const startMixedReview = () => {
    const sampleVocab = [...N5_VOCAB_LIST]
      .sort(() => Math.random() - 0.5)
      .slice(0, Math.max(6, quizLength - 4));
    const vQs = generateVocabQuestions(sampleVocab, N5_VOCAB_LIST, quizMode);
    const gQs = [...GRAMMAR_QUESTIONS].sort(() => Math.random() - 0.5).slice(0, 4);
    const combined = [...vQs, ...gQs].sort(() => Math.random() - 0.5);
    setQuizTitle('Mixed N5 Review');
    setQuizKey('mixed-all');
    setQuizSourceVocab(N5_VOCAB_LIST);
    setQuizQuestions(combined);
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
    setStreak((s) => (isCorrect ? s + 1 : 0));
  };

  const handleNext = () => {
    if (currentIndex + 1 < quizQuestions.length) {
      setCurrentIndex((i) => i + 1);
      setSelectedOption(null);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } else {
      const correctCount = answersLog.filter((a) => a.isCorrect).length;
      const pct = Math.round((correctCount / quizQuestions.length) * 100);
      if (quizKey) {
        setProgress((prev) => {
          const existing = prev[quizKey] || { bestScore: 0, attempts: 0 };
          return {
            ...prev,
            [quizKey]: {
              bestScore: Math.max(existing.bestScore, pct),
              attempts: existing.attempts + 1,
              lastScore: pct
            }
          };
        });
      }
      setView('results');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const currentQ = quizQuestions[currentIndex];
  const quizCorrectCount = answersLog.filter((a) => a.isCorrect).length;
  const quizScorePct =
    quizQuestions.length > 0 ? Math.round((quizCorrectCount / quizQuestions.length) * 100) : 0;

  return (
    <div
      className="min-h-screen bg-[#FAF8F5] text-slate-800 flex flex-col pb-24 sm:pb-12"
      style={{ fontFamily: "'Noto Sans JP', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif" }}
    >
      {/* Compact Sticky Header */}
      <header className="sticky top-0 z-30 bg-[#FAF8F5]/90 backdrop-blur-md border-b border-stone-200/80">
        <div className="max-w-2xl mx-auto px-4 h-16 flex items-center justify-between gap-2">
          <button
            onClick={() => setView('topics')}
            className="flex items-center gap-2.5 text-left active:opacity-75 transition-opacity"
          >
            <div className="w-9 h-9 rounded-xl bg-rose-500 text-white flex items-center justify-center shadow-sm font-bold text-lg">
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
            <div
              className="flex items-center gap-1 px-2.5 py-1.5 rounded-full bg-amber-50 border border-amber-200/80 text-amber-700 text-xs font-bold"
              title="Current answer streak"
            >
              <Flame className="w-3.5 h-3.5 fill-amber-500 text-amber-500" />
              <span>{streak}</span>
            </div>

            <button
              onClick={() => setShowRomaji((v) => !v)}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold border transition-all active:scale-95 ${
                showRomaji
                  ? 'bg-indigo-50 border-indigo-200 text-indigo-700'
                  : 'bg-white border-stone-200 text-stone-500'
              }`}
              title="Toggle Romaji Hints"
            >
              {showRomaji ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
              <span className="hidden xs:inline">Romaji</span>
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
            <div className="bg-gradient-to-br from-indigo-900 via-slate-800 to-slate-900 rounded-3xl p-5 text-white shadow-md relative overflow-hidden">
              <div className="absolute -right-4 -top-6 text-[110px] font-bold text-white/5 select-none pointer-events-none">
                桜
              </div>
              <div className="relative z-10 flex flex-col gap-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold bg-white/15 px-2.5 py-1 rounded-full text-rose-200">
                    <Sparkles className="w-3.5 h-3.5" />
                    Nihongo Ichiban N5
                  </span>
                  <span className="text-xs font-medium text-slate-300 flex items-center gap-1">
                    <Trophy className="w-3.5 h-3.5 text-amber-300" />
                    {totalMastered}/{topicCards.length} Mastered
                  </span>
                </div>

                <div>
                  <h2 className="text-xl font-bold tracking-tight">Ready to practice?</h2>
                  <p className="text-sm text-slate-300 mt-0.5">
                    {N5_VOCAB_LIST.length} N5 words across あ〜そ rows with dynamic distractors.
                  </p>
                </div>

                {/* Quick Mode & Length Selector */}
                <div className="flex flex-wrap items-center gap-2 pt-0.5">
                  <div className="inline-flex flex-wrap rounded-xl bg-white/10 p-0.5 text-[11px] font-semibold">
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
                          quizMode === m.id ? 'bg-white text-slate-900' : 'text-slate-200 hover:text-white'
                        }`}
                      >
                        {m.label}
                      </button>
                    ))}
                  </div>
                  <div className="inline-flex rounded-xl bg-white/10 p-0.5 text-[11px] font-semibold">
                    {[10, 15].map((len) => (
                      <button
                        key={len}
                        onClick={() => setQuizLength(len)}
                        className={`px-2.5 py-1 rounded-lg transition-all ${
                          quizLength === len ? 'bg-white text-slate-900' : 'text-slate-200 hover:text-white'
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
                    className="flex-1 flex items-center justify-center gap-2 bg-rose-500 hover:bg-rose-600 active:scale-[0.98] text-white font-semibold py-3 px-4 rounded-2xl transition-all shadow-sm text-sm"
                  >
                    <Shuffle className="w-4 h-4" />
                    Quick Mixed ({quizLength})
                  </button>
                  <button
                    onClick={() => setView('browse')}
                    className="flex items-center justify-center gap-1.5 bg-white/15 hover:bg-white/25 active:scale-[0.98] text-white font-semibold py-3 px-3.5 rounded-2xl transition-all text-sm"
                  >
                    <List className="w-4 h-4" />
                    Browse
                  </button>
                </div>
              </div>
            </div>

            {/* Category Filter Tabs */}
            <div className="flex items-center gap-2 overflow-x-auto pb-1">
              {['All', 'Vocab', 'Grammar', 'Custom'].map((tab) => {
                const isActive = activeTab === tab;
                const count =
                  tab === 'All'
                    ? topicCards.length
                    : tab === 'Custom'
                    ? topicCards.filter((t) => t.isCustom).length
                    : topicCards.filter((t) => t.category === tab && !t.isCustom).length;

                return (
                  <button
                    key={tab}
                    onClick={() => setActiveTab(tab)}
                    className={`shrink-0 flex items-center gap-1.5 px-4 py-2 rounded-full text-sm font-semibold transition-all active:scale-95 ${
                      isActive
                        ? 'bg-slate-900 text-white shadow-sm'
                        : 'bg-white text-stone-600 border border-stone-200 hover:border-stone-300'
                    }`}
                  >
                    <span>{tab}</span>
                    <span
                      className={`text-[11px] px-1.5 py-0.5 rounded-full ${
                        isActive ? 'bg-white/20 text-white' : 'bg-stone-100 text-stone-500'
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
              <div className="bg-white border border-stone-200 rounded-3xl p-8 text-center">
                <FileSpreadsheet className="w-10 h-10 text-stone-300 mx-auto mb-3" />
                <h3 className="font-bold text-slate-800">No custom topics yet</h3>
                <p className="text-sm text-stone-500 mt-1">
                  Custom topics saved on this device will appear here.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {filteredTopics.map((item) => {
                  const stat = progress[item.key];
                  const bestScore = stat?.bestScore ?? null;
                  const isVocab = item.category === 'Vocab';

                  return (
                    <button
                      key={item.key}
                      onClick={() =>
                        item.vocabEntries
                          ? startVocabQuiz(item.topic, item.key, item.vocabEntries)
                          : startStaticQuiz(item.topic, item.key, item.questions, false)
                      }
                      className="group bg-white border border-stone-200/90 hover:border-indigo-300 rounded-2xl p-4 text-left shadow-[0_1px_2px_rgba(0,0,0,0.03)] hover:shadow-md transition-all active:scale-[0.98] flex flex-col gap-3"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div
                          className={`inline-flex items-center gap-1.5 text-[11px] font-bold px-2.5 py-1 rounded-full ${
                            item.isCustom
                              ? 'bg-amber-50 text-amber-700'
                              : isVocab
                              ? 'bg-rose-50 text-rose-600'
                              : 'bg-indigo-50 text-indigo-600'
                          }`}
                        >
                          {isVocab ? (
                            <Languages className="w-3 h-3" />
                          ) : (
                            <BookOpen className="w-3 h-3" />
                          )}
                          {item.isCustom ? `Custom • ${item.category}` : item.category}
                        </div>

                        {bestScore !== null && (
                          <span
                            className={`text-xs font-bold px-2 py-0.5 rounded-full ${
                              bestScore >= 80
                                ? 'bg-emerald-50 text-emerald-700'
                                : 'bg-stone-100 text-stone-600'
                            }`}
                          >
                            Best {bestScore}%
                          </span>
                        )}
                      </div>

                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <h3 className="font-bold text-slate-900 text-base group-hover:text-indigo-700 transition-colors">
                            {item.topic}
                          </h3>
                          <p className="text-xs text-stone-500 mt-0.5">{item.subtitle}</p>
                        </div>
                        <div className="w-8 h-8 rounded-full bg-stone-50 group-hover:bg-indigo-50 flex items-center justify-center text-stone-400 group-hover:text-indigo-600 transition-colors shrink-0">
                          <ChevronRight className="w-4 h-4" />
                        </div>
                      </div>

                      <div className="w-full h-1.5 bg-stone-100 rounded-full overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all duration-500 ${
                            bestScore >= 80 ? 'bg-emerald-500' : 'bg-rose-400'
                          }`}
                          style={{ width: `${bestScore ?? 0}%` }}
                        />
                      </div>
                    </button>
                  );
                })}
              </div>
            )}

            {/* Credit Link */}
            <div className="pt-2 text-center">
              <a
                href="https://nihongoichiban.com/2011/04/30/complete-list-of-vocabulary-for-the-jlpt-n5/"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-xs font-medium text-stone-500 hover:text-indigo-600 transition-colors"
              >
                Vocab reference: Nihongo Ichiban JLPT N5 List
                <ExternalLink className="w-3 h-3" />
              </a>
            </div>
          </div>
        )}

        {/* ==================== VIEW: BROWSE VOCABULARY ==================== */}
        {view === 'browse' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-xl font-bold text-slate-900">Browse N5 Vocab</h2>
                <p className="text-xs text-stone-500 mt-0.5">
                  Showing {filteredBrowseVocab.length} of {N5_VOCAB_LIST.length} words (rows あ〜そ)
                </p>
              </div>
              <button
                onClick={() => setView('topics')}
                className="text-xs font-semibold text-indigo-600 bg-indigo-50 px-3 py-1.5 rounded-full"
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
                className="w-full pl-10 pr-4 py-3 rounded-2xl bg-white border border-stone-200 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-400"
              />
            </div>

            {/* Row Chips */}
            <div className="flex items-center gap-2 overflow-x-auto pb-1">
              {['All', ...vocabRows].map((r) => (
                <button
                  key={r}
                  onClick={() => setBrowseRow(r)}
                  className={`shrink-0 px-3.5 py-1.5 rounded-full text-xs font-semibold transition-all ${
                    browseRow === r
                      ? 'bg-slate-900 text-white'
                      : 'bg-white border border-stone-200 text-stone-600'
                  }`}
                >
                  {r}
                </button>
              ))}
            </div>

            {/* Vocab List Cards */}
            <div className="space-y-2">
              {filteredBrowseVocab.map((v, idx) => (
                <div
                  key={`${v.romaji}-${idx}`}
                  className="bg-white border border-stone-200/90 rounded-2xl px-4 py-3 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="flex items-baseline gap-2 flex-wrap">
                      <span className="text-lg font-bold text-slate-900">{v.kanji}</span>
                      {v.kanji !== v.furigana && (
                        <span className="text-xs font-medium text-rose-600">{v.furigana}</span>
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
            </div>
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
              <span className="text-xs font-bold text-indigo-600 bg-indigo-50 px-2.5 py-1 rounded-full shrink-0">
                {currentIndex + 1} / {quizQuestions.length}
              </span>
            </div>

            <div className="w-full h-2 bg-stone-200/80 rounded-full overflow-hidden">
              <div
                className="h-full bg-rose-500 rounded-full transition-all duration-300 ease-out"
                style={{
                  width: `${((currentIndex + (selectedOption !== null ? 1 : 0)) / quizQuestions.length) * 100}%`
                }}
              />
            </div>

            <div className="bg-white border border-stone-200/90 rounded-3xl p-6 shadow-sm text-center space-y-3">
              <span
                className={`inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-1 rounded-full ${
                  currentQ.category === 'Vocab'
                    ? 'bg-rose-50 text-rose-600'
                    : 'bg-indigo-50 text-indigo-600'
                }`}
              >
                {currentQ.category} • {currentQ.topic}
              </span>

              <h2 className="text-2xl sm:text-3xl font-bold text-slate-900 leading-relaxed pt-1 break-words">
                {currentQ.question}
              </h2>

              {currentQ.subtitleHint && (
                <p className="text-base font-medium text-stone-500">
                  {currentQ.subtitleHint}
                </p>
              )}

              {showRomaji && currentQ.romaji && (
                <p className="text-sm font-medium text-indigo-600/80 tracking-wide">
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
                  'bg-white border-stone-200 text-slate-800 hover:border-indigo-300 hover:bg-indigo-50/30 active:scale-[0.99]';
                let badgeStyle = 'bg-stone-100 text-stone-600';

                if (hasAnswered) {
                  if (isCorrect) {
                    btnStyle = 'bg-emerald-50 border-emerald-500 text-emerald-900 ring-1 ring-emerald-500';
                    badgeStyle = 'bg-emerald-500 text-white';
                  } else if (isSelected && !isCorrect) {
                    btnStyle = 'bg-red-50 border-red-400 text-red-900 ring-1 ring-red-400';
                    badgeStyle = 'bg-red-500 text-white';
                  } else {
                    btnStyle = 'bg-stone-50 border-stone-200 text-stone-400 opacity-75';
                    badgeStyle = 'bg-stone-200 text-stone-500';
                  }
                }

                return (
                  <button
                    key={idx}
                    disabled={hasAnswered}
                    onClick={() => handleSelectOption(idx)}
                    className={`w-full min-h-[58px] px-4 py-3.5 rounded-2xl border-2 text-left flex items-center justify-between gap-3 transition-all shadow-[0_1px_2px_rgba(0,0,0,0.02)] ${btnStyle}`}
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
                className={`rounded-3xl p-5 border-2 space-y-3 transition-all ${
                  selectedOption === currentQ.answer
                    ? 'bg-emerald-50/70 border-emerald-200'
                    : 'bg-rose-50/70 border-rose-200'
                }`}
              >
                <div className="flex items-center gap-2">
                  {selectedOption === currentQ.answer ? (
                    <>
                      <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
                      <span className="font-bold text-emerald-800 text-base">
                        Correct! せいかい！
                      </span>
                    </>
                  ) : (
                    <>
                      <XCircle className="w-5 h-5 text-rose-600 shrink-0" />
                      <span className="font-bold text-rose-800 text-base">
                        Not quite — Answer: {currentQ.options[currentQ.answer]}
                      </span>
                    </>
                  )}
                </div>

                {currentQ.vocabMeta && (
                  <div className="bg-white/70 rounded-xl p-3 text-xs grid grid-cols-2 sm:grid-cols-4 gap-2 border border-stone-200/60">
                    <div>
                      <span className="block text-[10px] font-bold text-stone-400 uppercase">Kanji</span>
                      <span className="font-bold text-slate-900">{currentQ.vocabMeta.kanji}</span>
                    </div>
                    <div>
                      <span className="block text-[10px] font-bold text-stone-400 uppercase">Furigana</span>
                      <span className="font-bold text-rose-600">{currentQ.vocabMeta.furigana}</span>
                    </div>
                    <div>
                      <span className="block text-[10px] font-bold text-stone-400 uppercase">Romaji</span>
                      <span className="font-semibold text-indigo-700">{currentQ.vocabMeta.romaji}</span>
                    </div>
                    <div>
                      <span className="block text-[10px] font-bold text-stone-400 uppercase">Meaning</span>
                      <span className="font-semibold text-slate-700">{currentQ.vocabMeta.meaning}</span>
                    </div>
                  </div>
                )}

                <p className="text-sm text-slate-700 leading-relaxed">{currentQ.explanation}</p>

                <button
                  onClick={handleNext}
                  className="w-full mt-2 flex items-center justify-center gap-2 bg-slate-900 hover:bg-slate-800 active:scale-[0.98] text-white font-bold py-3.5 rounded-2xl transition-all text-sm shadow-sm"
                >
                  {currentIndex + 1 < quizQuestions.length ? (
                    <>
                      Next Question
                      <ArrowRight className="w-4 h-4" />
                    </>
                  ) : (
                    <>
                      See Results
                      <Trophy className="w-4 h-4" />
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
            <div className="bg-white border border-stone-200 rounded-3xl p-6 text-center shadow-sm space-y-4">
              <div
                className={`w-16 h-16 rounded-2xl mx-auto flex items-center justify-center ${
                  quizScorePct >= 80
                    ? 'bg-emerald-100 text-emerald-600'
                    : quizScorePct >= 50
                    ? 'bg-amber-100 text-amber-600'
                    : 'bg-rose-100 text-rose-600'
                }`}
              >
                <Trophy className="w-8 h-8" />
              </div>

              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-stone-400">
                  {quizTitle}
                </p>
                <h2 className="text-4xl font-extrabold text-slate-900 mt-1">
                  {quizScorePct}%
                </h2>
                <p className="text-sm text-stone-600 mt-1">
                  You got <strong className="text-slate-900">{quizCorrectCount}</strong> out of{' '}
                  <strong className="text-slate-900">{quizQuestions.length}</strong> right.
                </p>
              </div>

              <div className="flex items-center gap-2.5 pt-2">
                <button
                  onClick={() =>
                    quizSourceVocab
                      ? startVocabQuiz(quizTitle, quizKey, quizSourceVocab)
                      : startStaticQuiz(quizTitle, quizKey, quizQuestions, true)
                  }
                  className="flex-1 flex items-center justify-center gap-2 bg-rose-500 hover:bg-rose-600 active:scale-[0.98] text-white font-bold py-3 px-4 rounded-2xl text-sm transition-all"
                >
                  <RotateCcw className="w-4 h-4" />
                  {quizSourceVocab ? 'Next Round' : 'Retry'}
                </button>
                <button
                  onClick={() => setView('topics')}
                  className="flex-1 flex items-center justify-center gap-2 bg-stone-100 hover:bg-stone-200 active:scale-[0.98] text-slate-800 font-bold py-3 px-4 rounded-2xl text-sm transition-all"
                >
                  <Layers className="w-4 h-4" />
                  All Topics
                </button>
              </div>
            </div>

            {answersLog.some((a) => !a.isCorrect) ? (
              <div className="space-y-3">
                <h3 className="text-sm font-bold text-slate-700 px-1">
                  Review Missed Questions ({answersLog.filter((a) => !a.isCorrect).length})
                </h3>
                {answersLog
                  .filter((a) => !a.isCorrect)
                  .map((entry, idx) => (
                    <div
                      key={idx}
                      className="bg-white border border-stone-200 rounded-2xl p-4 space-y-2 shadow-sm"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <p className="font-bold text-lg text-slate-900">
                          {entry.question.question}
                        </p>
                        <span className="text-[11px] font-bold bg-stone-100 text-stone-500 px-2 py-0.5 rounded-full shrink-0">
                          {entry.question.topic}
                        </span>
                      </div>
                      <div className="text-xs space-y-1">
                        <p className="text-red-600 font-medium">
                          Your answer: {entry.question.options[entry.selected]}
                        </p>
                        <p className="text-emerald-700 font-bold">
                          Correct answer: {entry.question.options[entry.question.answer]}
                        </p>
                      </div>
                      <p className="text-xs text-stone-600 leading-relaxed pt-1 border-t border-stone-100">
                        {entry.question.explanation}
                      </p>
                    </div>
                  ))}
              </div>
            ) : (
              <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-5 text-center">
                <p className="font-bold text-emerald-800 text-sm">
                  Perfect score! すばらしい！ Every question answered correctly.
                </p>
              </div>
            )}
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
                ? 'text-rose-600'
                : 'text-stone-400'
            }`}
          >
            <BookOpen className="w-5 h-5" />
            <span className="text-[11px] font-bold">Topics</span>
          </button>

          <button
            onClick={() => setView('browse')}
            className={`flex flex-col items-center justify-center gap-1 w-20 py-1.5 rounded-xl transition-colors ${
              view === 'browse' ? 'text-rose-600' : 'text-stone-400'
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