import api from '@/lib/api'
import type { UploadResponse } from '@/types/upload'

const UPLOAD_TIMEOUT_MS = 3 * 60 * 1000
const AUTH_STORAGE_KEY = 'worksphere-auth'

// The axios instance attaches the JWT via a request interceptor, so it is not
// present on api.defaults. Read it from the same persisted store instead.
function getAccessToken(): string {
  try {
    const stored = localStorage.getItem(AUTH_STORAGE_KEY)
    const state = stored ? JSON.parse(stored)?.state : null
    return typeof state?.accessToken === 'string' ? state.accessToken : ''
  } catch {
    return ''
  }
}

export const uploadService = {
  uploadFiles: (
    files: File[],
    onProgress: (percentage: number) => void = () => {},
  ): Promise<UploadResponse> => {
    const form = new FormData()
    files.forEach((file) => form.append('files', file, file.name))

    // XMLHttpRequest gives reliable upload progress events across browsers,
    // unlike axios' onUploadProgress which can fail to fire for FormData.
    return new Promise<UploadResponse>((resolve, reject) => {
      const xhr = new XMLHttpRequest()

      xhr.upload.addEventListener('progress', (event) => {
        if (event.lengthComputable) {
          onProgress(Math.min(100, Math.round((event.loaded * 100) / event.total)))
        }
      })

      xhr.addEventListener('load', () => {
        if (xhr.status >= 200 && xhr.status < 300) {
          try {
            resolve(JSON.parse(xhr.responseText) as UploadResponse)
          } catch {
            reject(new Error('Invalid upload response'))
          }
          return
        }
        reject(new Error(`Upload failed (${xhr.status})`))
      })

      xhr.addEventListener('error', () => reject(new Error('Network error during upload')))
      xhr.addEventListener('abort', () => reject(new Error('Upload aborted')))
      xhr.addEventListener('timeout', () => reject(new Error('Upload timed out')))

      const baseUrl = (api.defaults.baseURL ?? '').replace(/\/$/, '')
      xhr.open('POST', `${baseUrl}/upload`)
      xhr.timeout = UPLOAD_TIMEOUT_MS

      const token = getAccessToken()
      if (token) xhr.setRequestHeader('Authorization', `Bearer ${token}`)

      xhr.send(form)
    })
  },
}
