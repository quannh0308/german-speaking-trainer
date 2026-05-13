import { api } from './api';

// --- Interfaces ---

export interface SegmentScore {
  segmentIndex: number;
  score: number;
  maxScore: number;
  feedback?: string;
}

export interface Session {
  id: string;
  contentId: string;
  status: string;
  segmentScores: SegmentScore[];
  createdAt: string;
}

export interface RecordingUploadResponse {
  uploadUrl: string;
  recordingId: string;
}

export interface WordScore {
  expected: string;
  spoken: string;
  score: number;
  feedback?: string;
}

export interface AnalysisResult {
  segmentIndex: number;
  score: number;
  maxScore: number;
  wordScores: WordScore[];
  overallFeedback?: string;
}

// --- API Methods ---

/**
 * Start a new speaking session for a content item.
 */
export async function createSession(contentId: string): Promise<Session> {
  const result = await api.post<{
    sessionId: string;
    contentId: string;
    status: string;
    createdAt: string;
  }>('/sessions', { contentId });

  return {
    id: result.sessionId,
    contentId: result.contentId,
    status: result.status,
    segmentScores: [],
    createdAt: result.createdAt,
  };
}

/**
 * Upload a segment recording for a session.
 * First obtains a presigned S3 URL from the API, then uploads the blob directly to S3.
 */
export async function uploadRecording(
  sessionId: string,
  segmentIndex: number,
  blob: Blob,
): Promise<RecordingUploadResponse> {
  // Step 1: Get presigned upload URL from the backend
  const { uploadUrl, key } = await api.post<{
    uploadUrl: string;
    key: string;
    expiresIn: number;
  }>(`/sessions/${encodeURIComponent(sessionId)}/recordings`, {
    segmentIndex,
    contentType: blob.type || 'audio/webm',
  });

  // Step 2: Upload the blob directly to S3 using the presigned URL
  const uploadResponse = await fetch(uploadUrl, {
    method: 'PUT',
    headers: {
      'Content-Type': blob.type || 'audio/webm',
    },
    body: blob,
  });

  if (!uploadResponse.ok) {
    throw new Error(
      `Failed to upload recording to S3: ${uploadResponse.status} ${uploadResponse.statusText}`,
    );
  }

  return {
    uploadUrl,
    recordingId: key,
  };
}

/**
 * Trigger speech analysis for a recorded segment.
 */
export async function analyzeRecording(
  sessionId: string,
  segmentIndex: number,
  expectedText: string,
): Promise<AnalysisResult> {
  return api.post<AnalysisResult>(
    `/sessions/${encodeURIComponent(sessionId)}/analyze`,
    { segmentIndex, expectedText },
  );
}

/**
 * Get the current session state and scores.
 */
export async function getSession(sessionId: string): Promise<Session> {
  return api.get<Session>(`/sessions/${encodeURIComponent(sessionId)}`);
}
