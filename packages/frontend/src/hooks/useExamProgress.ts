import { useState, useCallback } from 'react';

export interface ExamAttempt {
  examId: string;
  score: number;
  maxScore: number;
  sections: { id: string; score: number; maxScore: number }[];
  completedAt: string;
  passed: boolean;
}

const STORAGE_KEY = 'exam_attempts';

function loadAttempts(): ExamAttempt[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch { return []; }
}

export function useExamProgress() {
  const [attempts, setAttempts] = useState<ExamAttempt[]>(loadAttempts);

  const saveAttempt = useCallback((attempt: ExamAttempt) => {
    setAttempts(prev => {
      const updated = [...prev, attempt];
      localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
      return updated;
    });
  }, []);

  const getBestScore = useCallback((examId: string): number | null => {
    const examAttempts = attempts.filter(a => a.examId === examId);
    if (examAttempts.length === 0) return null;
    return Math.max(...examAttempts.map(a => Math.round((a.score / a.maxScore) * 100)));
  }, [attempts]);

  const getAttemptCount = useCallback((examId: string): number => {
    return attempts.filter(a => a.examId === examId).length;
  }, [attempts]);

  return { attempts, saveAttempt, getBestScore, getAttemptCount };
}
