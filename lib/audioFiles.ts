/** File extension for an audio file, from its name or else its type. */
export function audioExtension(filename: string, mime: string) {
  const ext = /\.([^./\\]+)$/.exec(filename)?.[1].toLowerCase();
  if (ext && /^[a-z0-9]{2,5}$/.test(ext)) return ext;
  const map: Record<string, string> = {
    'audio/mpeg': 'mp3',
    'audio/mp3': 'mp3',
    'audio/wav': 'wav',
    'audio/x-wav': 'wav',
    'audio/wave': 'wav',
    'audio/mp4': 'm4a',
    'audio/x-m4a': 'm4a',
    'audio/aac': 'aac',
    'audio/ogg': 'ogg',
    'audio/opus': 'opus',
    'audio/flac': 'flac',
    'audio/webm': 'webm',
  };
  return map[mime] ?? 'mp3';
}
