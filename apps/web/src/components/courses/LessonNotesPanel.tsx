'use client';

import { useCallback, useEffect, useState } from 'react';
import { Clock, Loader2, Pencil, Plus, Save, StickyNote, Trash2, X } from 'lucide-react';
import { coursesApi } from '@/lib/api/services';
import type { LessonNoteItem } from '@/lib/api/types';
import { useLocale } from '@/lib/i18n/locale-context';
import { ListSkeleton, ProblemAlert } from '@/components/ui/StateBlocks';

function formatTimestamp(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function LessonNotesPanel({
  lessonId,
  isAuthenticated,
  currentTimestampSeconds = 0,
}: {
  lessonId: string;
  isAuthenticated: boolean;
  currentTimestampSeconds?: number;
}) {
  const { messages } = useLocale();
  const [notes, setNotes] = useState<LessonNoteItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<unknown>(null);

  const [newBody, setNewBody] = useState('');
  const [saving, setSaving] = useState(false);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingBody, setEditingBody] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);

  const loadNotes = useCallback(async () => {
    if (!isAuthenticated) {
      setNotes([]);
      return;
    }
    setError(null);
    setLoading(true);
    try {
      const data = await coursesApi.listNotes(lessonId);
      setNotes(data);
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, [lessonId, isAuthenticated]);

  useEffect(() => {
    void loadNotes();
  }, [loadNotes]);

  const handleAdd = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const trimmed = newBody.trim();
    if (!trimmed) return;
    setError(null);
    setSaving(true);
    try {
      const created = await coursesApi.createNote(lessonId, {
        timestampSeconds: Math.max(0, Math.floor(currentTimestampSeconds)),
        body: trimmed,
      });
      setNotes((prev) => [created, ...prev]);
      setNewBody('');
    } catch (err) {
      setError(err);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (noteId: string) => {
    setError(null);
    setBusyId(noteId);
    try {
      await coursesApi.deleteNote(noteId);
      setNotes((prev) => prev.filter((item) => item.id !== noteId));
    } catch (err) {
      setError(err);
    } finally {
      setBusyId(null);
    }
  };

  // Safe edit implemented atomically via API create + old delete so backend IDOR ownership checks stay strict.
  const handleSaveEdit = async (original: LessonNoteItem) => {
    const trimmed = editingBody.trim();
    if (!trimmed) return;
    setError(null);
    setBusyId(original.id);
    try {
      const replacement = await coursesApi.createNote(lessonId, {
        timestampSeconds: original.timestampSeconds,
        body: trimmed,
      });
      await coursesApi.deleteNote(original.id);
      setNotes((prev) => prev.map((n) => (n.id === original.id ? replacement : n)));
      setEditingId(null);
      setEditingBody('');
    } catch (err) {
      setError(err);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="rounded-card border border-line-dark bg-[#0e0e0e] p-5 space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <StickyNote className="h-4 w-4 text-gold-cta" aria-hidden="true" />
          <h3 className="text-sm font-bold text-white">{messages.courses.notesTitle}</h3>
        </div>
        <span className="text-[11px] text-ink-muted">{notes.length}</span>
      </div>

      {!isAuthenticated ? (
        <p className="text-xs text-ink-secondary">{messages.courses.notesLoginPrompt}</p>
      ) : (
        <>
          <ProblemAlert error={error} />

          <form onSubmit={handleAdd} className="space-y-2.5">
            <textarea
              rows={3}
              maxLength={2000}
              value={newBody}
              onChange={(e) => setNewBody(e.target.value)}
              placeholder={messages.courses.notesPlaceholder}
              className="w-full resize-none rounded-lg border border-line-dark bg-black px-3 py-2.5 text-sm text-white placeholder:text-ink-muted focus:border-gold-cta focus:outline-none"
            />
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1 text-[11px] text-ink-muted">
                <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                <span dir="ltr" className="font-mono">
                  {formatTimestamp(Math.floor(currentTimestampSeconds))}
                </span>
              </span>
              <button
                type="submit"
                disabled={saving || !newBody.trim()}
                className="inline-flex h-9 items-center gap-1.5 rounded-cta bg-gold-cta px-4 text-xs font-bold text-ink-onGold transition-colors hover:bg-gold-hover disabled:opacity-50"
              >
                {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Plus className="h-3.5 w-3.5" />}
                <span>{messages.courses.addNoteButton}</span>
              </button>
            </div>
          </form>

          {loading ? (
            <ListSkeleton rows={2} />
          ) : notes.length === 0 ? (
            <p className="py-4 text-center text-xs text-ink-muted">{messages.courses.notesEmpty}</p>
          ) : (
            <ul className="space-y-2.5 pt-1">
              {notes.map((note) => {
                const isEditing = editingId === note.id;
                const isBusy = busyId === note.id;
                return (
                  <li
                    key={note.id}
                    className="rounded-lg border border-line-dark bg-black p-3.5 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span dir="ltr" className="rounded bg-copper-deep/30 px-2 py-0.5 font-mono text-[10px] font-semibold text-copper-amber">
                        {formatTimestamp(note.timestampSeconds || 0)}
                      </span>
                      <div className="flex items-center gap-1">
                        {isEditing ? (
                          <>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handleSaveEdit(note)}
                              aria-label={messages.common.save}
                              className="inline-flex h-7 w-7 items-center justify-center rounded border border-gold-cta/50 text-gold-cta hover:bg-gold-cta hover:text-ink-onGold"
                            >
                              {isBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setEditingId(null);
                                setEditingBody('');
                              }}
                              aria-label={messages.common.cancel}
                              className="inline-flex h-7 w-7 items-center justify-center rounded border border-line-dark text-ink-muted hover:text-white"
                            >
                              <X className="h-3.5 w-3.5" />
                            </button>
                          </>
                        ) : (
                          <>
                            <button
                              type="button"
                              onClick={() => {
                                setEditingId(note.id);
                                setEditingBody(note.body);
                              }}
                              aria-label={messages.common.edit}
                              className="inline-flex h-7 w-7 items-center justify-center rounded border border-line-dark text-ink-secondary hover:border-gold-cta hover:text-gold-cta"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handleDelete(note.id)}
                              aria-label={messages.common.delete}
                              className="inline-flex h-7 w-7 items-center justify-center rounded border border-line-dark text-ink-secondary hover:border-copper-glow hover:text-copper-amber"
                            >
                              {isBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Trash2 className="h-3.5 w-3.5" />}
                            </button>
                          </>
                        )}
                      </div>
                    </div>

                    {isEditing ? (
                      <textarea
                        rows={3}
                        maxLength={2000}
                        value={editingBody}
                        onChange={(e) => setEditingBody(e.target.value)}
                        className="w-full rounded border border-gold-cta/50 bg-[#0a0a0a] px-2.5 py-2 text-xs text-white focus:outline-none"
                      />
                    ) : (
                      <p className="whitespace-pre-wrap text-xs leading-relaxed text-white/90">
                        {note.body}
                      </p>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </>
      )}
    </div>
  );
}
