import { useNavigate } from 'react-router-dom';
import { useExamProgress } from '../hooks/useExamProgress';

const examModules = import.meta.glob('/data/exams/*.json', { eager: true });
const exams = Object.values(examModules).map((m: any) => m.default || m);

function ExamsPage() {
  const navigate = useNavigate();
  const { getBestScore, getAttemptCount } = useExamProgress();

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-fg ">Mock Exams</h2>
        <p className="text-fg-muted  mt-1">Practice with real Goethe-Institut exam format</p>
      </div>

      <div className="grid gap-4">
        {exams.map(exam => {
          const best = getBestScore(exam.id);
          const count = getAttemptCount(exam.id);
          const passed = best !== null && best >= 60;

          return (
            <div key={exam.id} className="bg-surface  rounded-lg shadow p-6 flex items-center justify-between">
              <div className="flex-1">
                <div className="flex items-center gap-3">
                  <h3 className="text-lg font-semibold text-fg ">{exam.title}</h3>
                  <span className="px-2 py-0.5 text-xs font-medium bg-accent-soft  text-accent-strong  rounded">
                    {exam.level}
                  </span>
                  {passed && <span className="text-success  text-sm font-medium">✅ Passed</span>}
                </div>
                <div className="flex items-center gap-4 mt-2 text-sm text-fg-subtle ">
                  <span>⏱ {exam.timeLimit} min</span>
                  <span>📝 {exam.sections.reduce((t: number, s: any) => t + s.questions.length, 0)} questions</span>
                  {best !== null && <span>🏆 Best: {best}%</span>}
                  {count > 0 && <span>🔄 {count} attempt{count > 1 ? 's' : ''}</span>}
                </div>
              </div>
              <button
                onClick={() => navigate(`/exams/${exam.id}`)}
                className="px-4 py-2 bg-accent hover:bg-accent-strong text-accent-fg rounded-lg font-medium transition-colors"
              >
                {count > 0 ? 'Retry' : 'Start'}
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export default ExamsPage;
