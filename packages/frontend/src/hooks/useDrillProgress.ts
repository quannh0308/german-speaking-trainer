const STORAGE_KEY = 'grammar_drill_progress';
import { saveToCloud } from "../services/user-state-sync";

export interface DrillScore {
  drillId: string;
  correct: number;
  total: number;
  completedAt: string;
}

interface DrillProgress {
  scores: DrillScore[];
}

function load(): DrillProgress {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : { scores: [] };
  } catch {
    return { scores: [] };
  }
}

function save(data: DrillProgress) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(data)); saveToCloud("drillprogress", data);
}

export function useDrillProgress() {
  const getScores = (drillId: string): DrillScore[] =>
    load().scores.filter(s => s.drillId === drillId);

  const getBestScore = (drillId: string): DrillScore | null => {
    const scores = getScores(drillId);
    if (!scores.length) return null;
    return scores.reduce((best, s) => (s.correct / s.total > best.correct / best.total ? s : best));
  };

  const getAllBestScores = (): Record<string, DrillScore> => {
    const progress = load();
    const map: Record<string, DrillScore> = {};
    for (const s of progress.scores) {
      if (!map[s.drillId] || s.correct / s.total > map[s.drillId].correct / map[s.drillId].total) {
        map[s.drillId] = s;
      }
    }
    return map;
  };

  const saveScore = (score: DrillScore) => {
    const data = load();
    data.scores.push(score);
    save(data);
  };

  return { getScores, getBestScore, getAllBestScores, saveScore };
}
