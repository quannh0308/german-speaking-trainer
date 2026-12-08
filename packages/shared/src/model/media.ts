export function segmentAudioKey(contentId: string, segmentIndex: number): string {
  return `content/${contentId}/seg-${segmentIndex}.mp3`;
}

export function contentAudioKey(contentId: string): string {
  return `content/${contentId}/audio.mp3`;
}

export function coverImageKey(contentId: string): string {
  return `covers/${contentId}.jpg`;
}

export function videoKey(contentId: string): string {
  return `video/${contentId}.mp4`;
}

export function sceneImageKey(contentId: string, segmentIndex: number): string {
  return `scenes/${contentId}/seg-${segmentIndex}.jpg`;
}

export function contentThumbnailKey(contentId: string): string {
  return `content/${contentId}.jpg`;
}

export function contentMediaKey(contentId: string, extension: string): string {
  return `content/${contentId}${extension}`;
}

export function recordingKey(sessionId: string, segmentIndex: number): string {
  return `recordings/${sessionId}/seg-${segmentIndex}.webm`;
}

export function transcriptKey(jobName: string): string {
  return `transcriptions/${jobName}.json`;
}
