'use client';

import { use, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, ArrowRight, Loader2, Plus } from 'lucide-react';
import { ProblemAlert } from '@/components/ui/StateBlocks';
import { contentAdminApi } from '@/lib/api/dashboard-services';
import { useLocale, type SupportedLocale } from '@/lib/i18n/locale-context';

export default function InstructorQuizBuilderPage({
  params,
}: {
  params: Promise<{ locale: string; id: string }>;
}) {
  const { locale: raw, id: quizId } = use(params);
  const locale: SupportedLocale = raw === 'en' ? 'en' : 'ar';
  const { messages, dir } = useLocale();
  const BackArrow = dir === 'rtl' ? ArrowRight : ArrowLeft;

  const [questionType, setQuestionType] = useState<'SINGLE_CHOICE' | 'MULTIPLE_CHOICE' | 'TRUE_FALSE'>('SINGLE_CHOICE');
  const [promptAr, setPromptAr] = useState('');
  const [promptEn, setPromptEn] = useState('');
  const [explanationAr, setExplanationAr] = useState('');
  const [explanationEn, setExplanationEn] = useState('');
  const [points, setPoints] = useState(1);
  const [addedCount, setAddedCount] = useState(0);
  const [options, setOptions] = useState([
    { labelAr: '', labelEn: '', isCorrect: true },
    { labelAr: '', labelEn: '', isCorrect: false },
    { labelAr: '', labelEn: '', isCorrect: false },
    { labelAr: '', labelEn: '', isCorrect: false },
  ]);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<unknown>(null);

  const handleOptionChange = (idx: number, patch: Partial<(typeof options)[number]>) => {
    setOptions((prev) =>
      prev.map((opt, i) => {
        if (i !== idx) {
          if (patch.isCorrect && questionType !== 'MULTIPLE_CHOICE') {
            return { ...opt, isCorrect: false };
          }
          return opt;
        }
        return { ...opt, ...patch };
      }),
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const validOptions = options.filter((o) => o.labelAr.trim() && o.labelEn.trim());
    if (validOptions.length < 2 || !validOptions.some((o) => o.isCorrect)) {
      setError(new Error(messages.instructor.questionValidationError));
      return;
    }

    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      await contentAdminApi.addQuestion(quizId, {
        sortOrder: addedCount + 1,
        questionType,
        promptAr: promptAr.trim(),
        promptEn: promptEn.trim(),
        explanationAr: explanationAr.trim() || undefined,
        explanationEn: explanationEn.trim() || undefined,
        points: Number(points),
        options: validOptions.map((o, idx) => ({
          sortOrder: idx + 1,
          labelAr: o.labelAr.trim(),
          labelEn: o.labelEn.trim(),
          isCorrect: o.isCorrect,
        })),
      });
      setAddedCount((c) => c + 1);
      setPromptAr('');
      setPromptEn('');
      setExplanationAr('');
      setExplanationEn('');
      setOptions([
        { labelAr: '', labelEn: '', isCorrect: true },
        { labelAr: '', labelEn: '', isCorrect: false },
        { labelAr: '', labelEn: '', isCorrect: false },
        { labelAr: '', labelEn: '', isCorrect: false },
      ]);
      setNotice(messages.dashboard.savedSuccess);
    } catch (err) {
      setError(err);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <Link
          href={`/${locale}/dashboard/instructor/quizzes`}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-ink-secondary hover:text-gold-cta"
        >
          <BackArrow className="h-4 w-4" />
          <span>{messages.instructor.navQuizzes}</span>
        </Link>
        <span dir="ltr" className="font-mono text-xs text-ink-muted">
          {quizId}
        </span>
      </div>

      {error ? <ProblemAlert error={error} /> : null}
      {notice ? (
        <div className="rounded-card border border-emerald-500/40 bg-emerald-950/30 p-3 text-xs text-emerald-300">
          {notice} ({addedCount})
        </div>
      ) : null}

      <form onSubmit={handleSubmit} className="rounded-card border border-line-dark bg-[#121212] p-5 space-y-4">
        <h2 className="text-base font-bold text-white">{messages.instructor.addQuestionsCta}</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          <select
            value={questionType}
            onChange={(e) => setQuestionType(e.target.value as typeof questionType)}
            className="h-10 rounded-cta border border-line-dark bg-black px-3 text-xs text-white"
          >
            <option value="SINGLE_CHOICE">SINGLE_CHOICE</option>
            <option value="MULTIPLE_CHOICE">MULTIPLE_CHOICE</option>
            <option value="TRUE_FALSE">TRUE_FALSE</option>
          </select>
          <input
            type="number"
            min={1}
            max={20}
            value={points}
            onChange={(e) => setPoints(Number(e.target.value))}
            className="h-10 rounded-cta border border-line-dark bg-black px-3 text-xs text-white"
          />
        </div>

        <div className="grid gap-3 md:grid-cols-2">
          <textarea
            required
            rows={2}
            value={promptAr}
            onChange={(e) => setPromptAr(e.target.value)}
            placeholder={messages.instructor.promptArPlaceholder}
            className="rounded-lg border border-line-dark bg-black p-3 text-xs text-white"
          />
          <textarea
            required
            rows={2}
            dir="ltr"
            value={promptEn}
            onChange={(e) => setPromptEn(e.target.value)}
            placeholder={messages.instructor.promptEnPlaceholder}
            className="rounded-lg border border-line-dark bg-black p-3 text-xs text-white"
          />
        </div>

        <div className="space-y-2.5">
          {options.map((opt, idx) => (
            <div key={idx} className="grid gap-2 rounded-lg border border-line-dark bg-[#0d0d0d] p-3 md:grid-cols-[auto_1fr_1fr] md:items-center">
              <label className="inline-flex items-center gap-2 text-xs text-gold-cta">
                <input
                  type={questionType === 'MULTIPLE_CHOICE' ? 'checkbox' : 'radio'}
                  name="correctOpt"
                  checked={opt.isCorrect}
                  onChange={(e) => handleOptionChange(idx, { isCorrect: e.target.checked })}
                  className="accent-gold-cta"
                />
                <span dir="ltr" className="font-mono">
                  #{idx + 1}
                </span>
              </label>
              <input
                type="text"
                value={opt.labelAr}
                onChange={(e) => handleOptionChange(idx, { labelAr: e.target.value })}
                placeholder={messages.instructor.optionArPlaceholder}
                className="h-9 rounded border border-line-dark bg-black px-3 text-xs text-white"
              />
              <input
                type="text"
                dir="ltr"
                value={opt.labelEn}
                onChange={(e) => handleOptionChange(idx, { labelEn: e.target.value })}
                placeholder={messages.instructor.optionEnPlaceholder}
                className="h-9 rounded border border-line-dark bg-black px-3 text-xs text-white"
              />
            </div>
          ))}
        </div>

        <div className="grid gap-3 md:grid-cols-2">
          <input
            type="text"
            value={explanationAr}
            onChange={(e) => setExplanationAr(e.target.value)}
            placeholder={messages.instructor.explanationArPlaceholder}
            className="h-10 rounded-cta border border-line-dark bg-black px-3 text-xs text-white"
          />
          <input
            type="text"
            dir="ltr"
            value={explanationEn}
            onChange={(e) => setExplanationEn(e.target.value)}
            placeholder={messages.instructor.explanationEnPlaceholder}
            className="h-10 rounded-cta border border-line-dark bg-black px-3 text-xs text-white"
          />
        </div>

        <button
          type="submit"
          disabled={saving}
          className="inline-flex h-10 items-center gap-1.5 rounded-cta bg-gold-cta px-5 text-xs font-bold text-ink-onGold disabled:opacity-50"
        >
          {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
          <span>{messages.instructor.saveQuestionBtn}</span>
        </button>
      </form>
    </div>
  );
}
