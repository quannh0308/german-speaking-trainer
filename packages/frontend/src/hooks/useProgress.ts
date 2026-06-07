const STORAGE_KEY = 'germanapp_progress';
import { saveToCloud } from "../services/user-state-sync";

interface ProgressData {
  completed: Record<string, number[]>; // unitId -> lesson indices
}

function getProgress(): ProgressData {
  const raw = localStorage.getItem(STORAGE_KEY);
  return raw ? JSON.parse(raw) : { completed: {} };
}

function saveProgress(data: ProgressData) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(data)); saveToCloud("progress", data);
}

export function markLessonComplete(unitId: string, lessonIdx: number) {
  const data = getProgress();
  if (!data.completed[unitId]) data.completed[unitId] = [];
  if (!data.completed[unitId].includes(lessonIdx)) {
    data.completed[unitId].push(lessonIdx);
  }
  saveProgress(data);
}

export function getUnitProgress(unitId: string): number[] {
  return getProgress().completed[unitId] || [];
}

export function isUnitUnlocked(_unitId: string, unitIndex: number, unitIds: string[]): boolean {
  if (unitIndex === 0) return true;
  const prevUnitId = unitIds[unitIndex - 1];
  // Unlock if previous unit's test (last lesson) is complete
  const prevCompleted = getProgress().completed[prevUnitId] || [];
  // We consider a unit done if at least 3 lessons completed (including test)
  return prevCompleted.length >= 3;
}
