import { useState, useEffect } from 'react';
import { verbEnding } from '@german-trainer/shared';
import type { GrammarReview as GrammarReviewData, Person, SentenceRole } from '@german-trainer/shared';

interface Props {
  contentId: string;
  onContinue: () => void;
}

export const ROLE_STYLE: Record<SentenceRole, { label: string; className: string }> = {
  subject: { label: 'subject', className: 'bg-info-soft text-info-strong' },
  verb: { label: 'verb', className: 'bg-accent-soft text-accent-strong' },
  accusative: { label: 'accusative', className: 'bg-success-soft text-success-strong' },
  dative: { label: 'dative', className: 'bg-warning-soft text-warning-strong' },
  time: { label: 'time', className: 'bg-surface-3 text-fg' },
  place: { label: 'place', className: 'bg-surface-3 text-fg' },
  other: { label: 'other', className: 'bg-surface-2 text-fg-muted' },
};

const PERSON_ROWS: Array<[Person, Person]> = [['ich', 'wir'], ['du', 'ihr'], ['er/sie/es', 'sie/Sie']];

function VerbForm({ infinitive, form }: { infinitive: string; form: string }) {
  const { stem, ending } = verbEnding(infinitive, form);
  if (!ending) return <span className="font-semibold text-warning-strong">{form}</span>;
  return (
    <span className="text-fg">
      {stem}
      <span className="font-semibold text-accent-strong">{ending}</span>
    </span>
  );
}

export function GrammarReviewView({ data, onContinue }: { data: GrammarReviewData; onContinue: () => void }) {
  const usedRoles = Array.from(new Set(data.sentences.flatMap(s => s.parts.map(p => p.role))));

  return (
    <div className="max-w-2xl mx-auto p-4 flex flex-col gap-3">
      <h2 className="text-xl font-bold text-fg">📖 Grammar</h2>

      <section className="bg-accent-soft border border-accent rounded-xl p-4">
        <h3 className="font-semibold text-accent-strong">💡 {data.rule.title}</h3>
        <p className="text-sm text-fg mt-1">{data.rule.summary}</p>
        {data.rule.example && (
          <p className="text-sm mt-2">
            <span className="font-medium text-fg">{data.rule.example}</span>
            {data.rule.exampleEnglish && <span className="text-fg-subtle"> · {data.rule.exampleEnglish}</span>}
          </p>
        )}
      </section>

      {data.sentences.length > 0 && (
        <section className="bg-surface rounded-xl shadow p-4">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <h3 className="font-semibold text-fg">🧩 Sentence parts</h3>
            {usedRoles.length > 0 && (
              <div className="flex flex-wrap gap-1" aria-label="Colour legend">
                {usedRoles.map(role => (
                  <span key={role} className={`px-1.5 py-0.5 rounded text-[11px] ${ROLE_STYLE[role].className}`}>{ROLE_STYLE[role].label}</span>
                ))}
              </div>
            )}
          </div>
          <ul className="space-y-3">
            {data.sentences.map((s, i) => (
              <li key={i}>
                {s.parts.length > 0 ? (
                  <div className="flex flex-wrap gap-1">
                    {s.parts.map((p, pi) => (
                      <span key={pi} title={ROLE_STYLE[p.role].label} className={`px-1.5 py-0.5 rounded text-sm font-medium ${ROLE_STYLE[p.role].className}`}>
                        {p.text}
                      </span>
                    ))}
                  </div>
                ) : (
                  <p className="text-sm font-medium text-fg">{s.german}</p>
                )}
                <p className="text-xs text-fg-subtle mt-1">
                  {s.english}
                  {s.note && <span className="text-fg-muted"> · {s.note}</span>}
                </p>
              </li>
            ))}
          </ul>
        </section>
      )}

      {data.verbs.length > 0 && (
        <section className="bg-surface rounded-xl shadow p-4">
          <h3 className="font-semibold text-fg mb-2">🔤 Verbs</h3>
          <div className="grid gap-3 sm:grid-cols-2">
            {data.verbs.map(v => (
              <div key={v.infinitive}>
                <p className="text-sm mb-1">
                  <span className="font-semibold text-fg">{v.infinitive}</span>
                  {v.english && <span className="text-fg-subtle"> · {v.english}</span>}
                  {v.irregular && <span className="ml-2 px-1.5 py-0.5 rounded text-[11px] bg-warning-soft text-warning-strong">stem change</span>}
                </p>
                <table className="w-full text-sm">
                  <tbody>
                    {PERSON_ROWS.map(([left, right]) => (
                      <tr key={left} className="border-t border-border">
                        <td className="py-0.5 pr-2 text-fg-subtle w-16">{left}</td>
                        <td className="py-0.5 pr-3"><VerbForm infinitive={v.infinitive} form={v.forms[left]} /></td>
                        <td className="py-0.5 pr-2 text-fg-subtle w-16">{right}</td>
                        <td className="py-0.5"><VerbForm infinitive={v.infinitive} form={v.forms[right]} /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ))}
          </div>
        </section>
      )}

      {data.mistakes.length > 0 && (
        <section className="bg-surface rounded-xl shadow p-4">
          <h3 className="font-semibold text-fg mb-2">⚠️ Watch out</h3>
          <ul className="space-y-2">
            {data.mistakes.map((m, i) => (
              <li key={i} className="text-sm">
                <span className="text-danger-strong line-through">{m.wrong}</span>
                <span className="text-fg-subtle"> → </span>
                <span className="text-success-strong font-medium">{m.right}</span>
                {m.why && <p className="text-xs text-fg-subtle">{m.why}</p>}
              </li>
            ))}
          </ul>
        </section>
      )}

      <button onClick={onContinue} className="mt-1 px-6 py-3 bg-accent text-accent-fg rounded-lg font-medium hover:bg-accent-strong self-center">
        Continue to Practice Drills →
      </button>
    </div>
  );
}

export default function GrammarReview({ contentId, onContinue }: Props) {
  const [data, setData] = useState<GrammarReviewData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      try {
        const { api } = await import('../../services/api');
        const result = await api.post<GrammarReviewData>(`/lessons/${contentId}/grammar-review`);
        if (result?.version !== 2) throw new Error('Grammar review has an old format');
        setData(result);
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Failed to load grammar review');
      } finally {
        setLoading(false);
      }
    })();
  }, [contentId]);

  if (loading) return (
    <div className="text-center py-8">
      <div className="animate-spin w-8 h-8 border-4 border-accent border-t-transparent rounded-full mx-auto mb-3" />
      <p className="text-fg-subtle">Loading grammar review...</p>
    </div>
  );

  if (error || !data) return (
    <div className="text-center py-8">
      <p className="text-danger mb-4">{error || 'No data'}</p>
      <button onClick={onContinue} className="px-5 py-2.5 bg-accent text-accent-fg rounded-lg">Skip to Practice →</button>
    </div>
  );

  return <GrammarReviewView data={data} onContinue={onContinue} />;
}
