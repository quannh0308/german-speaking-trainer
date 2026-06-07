import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import curriculum from '../../../../data/curriculum/a1.json';
import { markLessonComplete, getUnitProgress, isUnitUnlocked } from '../hooks/useProgress';

const unitIds = curriculum.units.map(u => u.id);

export default function JourneyPage() {
  const navigate = useNavigate();
  const [expandedUnit, setExpandedUnit] = useState<string | null>(null);
  const [, setTick] = useState(0); // force re-render on completion

  function getUnitStatus(unitId: string, idx: number) {
    if (!isUnitUnlocked(unitId, idx, unitIds)) return 'locked';
    const unit = curriculum.units[idx];
    const progress = getUnitProgress(unitId);
    if (progress.length >= unit.lessons.length) return 'complete';
    return 'current';
  }

  function handleLessonClick(unitId: string, lessonIdx: number, lesson: typeof curriculum.units[0]['lessons'][0]) {
    markLessonComplete(unitId, lessonIdx);
    setTick(t => t + 1);
    if (lesson.type === 'speaking' || lesson.type === 'vocabulary' || lesson.type === 'test') {
      navigate(`/player/${lesson.contentId}`);
    }
  }

  const statusColor = { complete: '#22c55e', current: '#eab308', locked: '#6b7280' };

  return (
    <div style={{ padding: '1rem', maxWidth: 480, margin: '0 auto' }}>
      <h1 style={{ fontSize: '1.5rem', fontWeight: 700, marginBottom: '1.5rem' }}>🗺️ A1 Lernreise</h1>
      <div style={{ position: 'relative' }}>
        {curriculum.units.map((unit, idx) => {
          const status = getUnitStatus(unit.id, idx);
          const color = statusColor[status];
          const progress = getUnitProgress(unit.id);
          const isExpanded = expandedUnit === unit.id;

          return (
            <div key={unit.id} style={{ marginBottom: '0.5rem' }}>
              {/* Connector line */}
              {idx > 0 && (
                <div style={{ width: 3, height: 20, background: '#d1d5db', margin: '0 auto' }} />
              )}
              {/* Node */}
              <div
                onClick={() => status !== 'locked' && setExpandedUnit(isExpanded ? null : unit.id)}
                style={{
                  border: `3px solid ${color}`,
                  borderRadius: 12,
                  padding: '0.75rem 1rem',
                  background: status === 'locked' ? '#f3f4f6' : '#fff',
                  cursor: status === 'locked' ? 'not-allowed' : 'pointer',
                  opacity: status === 'locked' ? 0.5 : 1,
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <span style={{
                    width: 28, height: 28, borderRadius: '50%', background: color,
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    color: '#fff', fontSize: 14, fontWeight: 700,
                  }}>
                    {status === 'complete' ? '✓' : idx + 1}
                  </span>
                  <div>
                    <div style={{ fontWeight: 600 }}>{unit.title}</div>
                    <div style={{ fontSize: 12, color: '#6b7280' }}>
                      {unit.englishTitle} · {progress.length}/{unit.lessons.length}
                    </div>
                  </div>
                </div>
              </div>
              {/* Expanded lessons */}
              {isExpanded && status !== 'locked' && (
                <div style={{ marginLeft: 32, marginTop: 8 }}>
                  {unit.lessons.map((lesson, li) => {
                    const done = progress.includes(li);
                    return (
                      <div
                        key={li}
                        onClick={() => handleLessonClick(unit.id, li, lesson)}
                        style={{
                          padding: '0.5rem 0.75rem', marginBottom: 4, borderRadius: 8,
                          background: done ? '#dcfce7' : '#f9fafb', cursor: 'pointer',
                          display: 'flex', alignItems: 'center', gap: 8,
                        }}
                      >
                        <span>{done ? '✅' : lesson.type === 'test' ? '📝' : lesson.type === 'grammar' ? '📖' : '🎙️'}</span>
                        <div>
                          <div style={{ fontSize: 14 }}>{lesson.title}</div>
                          <div style={{ fontSize: 11, color: '#9ca3af' }}>{lesson.englishTitle}</div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
