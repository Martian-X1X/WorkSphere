export interface UploadResultDto {
  url: string
  fileName: string
  contentType: string
  fileSizeBytes: number
}

export interface PendingAttachment {
  id: string
  file: File
  preview?: string
  status: 'pending' | 'uploading' | 'done' | 'error'
  progress: number
  error?: string
  result?: UploadResultDto
}

export interface UploadResponse {
  data: UploadResultDto[]
  errors: string[]
}
