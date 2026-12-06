export const ALLOWED_FILE_TYPES: readonly string[] = [
  'image/jpeg', 'image/png', 'image/gif', 'image/webp', 'image/svg+xml',
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.ms-powerpoint',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'text/plain', 'text/csv', 'text/markdown',
  'application/zip', 'application/x-zip-compressed',
  'video/mp4', 'video/webm',
]

export const MAX_FILE_SIZE_BYTES = 25 * 1024 * 1024
export const MAX_FILES_PER_MESSAGE = 10

export type FileValidation = { valid: true } | { valid: false; error: string }

export function validateFile(file: File): FileValidation {
  if (!ALLOWED_FILE_TYPES.includes(file.type)) {
    return { valid: false, error: `${file.name}: file type not allowed` }
  }
  if (file.size === 0) {
    return { valid: false, error: `${file.name}: file is empty` }
  }
  if (file.size > MAX_FILE_SIZE_BYTES) {
    return { valid: false, error: `${file.name}: exceeds 25 MB limit` }
  }
  return { valid: true }
}

export type FileKind = 'image' | 'video' | 'spreadsheet' | 'document' | 'archive' | 'other'

export function getFileKind(contentType: string): FileKind {
  if (contentType.startsWith('image/')) return 'image'
  if (contentType.startsWith('video/')) return 'video'
  if (contentType.includes('spreadsheet') || contentType.includes('excel') || contentType === 'text/csv') {
    return 'spreadsheet'
  }
  if (
    contentType === 'application/pdf' ||
    contentType.includes('word') ||
    contentType === 'text/plain' ||
    contentType === 'text/markdown'
  ) {
    return 'document'
  }
  if (contentType === 'application/zip' || contentType === 'application/x-zip-compressed') {
    return 'archive'
  }
  return 'other'
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`
}
