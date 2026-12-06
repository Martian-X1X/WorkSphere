import { useCallback, useEffect, useRef, useState } from 'react'
import toast from 'react-hot-toast'

import {
  MAX_FILES_PER_MESSAGE,
  validateFile,
} from '@/lib/uploadConfig'
import { uploadService } from '@/services/uploadService'
import type { PendingAttachment, UploadResultDto } from '@/types/upload'

function createAttachmentId(): string {
  return typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(16).slice(2)}`
}

export function useFileUpload() {
  const [attachments, setAttachments] = useState<PendingAttachment[]>([])
  const attachmentsRef = useRef<PendingAttachment[]>([])
  const uploadingRef = useRef(false)

  const commit = useCallback((next: PendingAttachment[]) => {
    attachmentsRef.current = next
    setAttachments(next)
  }, [])

  const releasePreviews = useCallback((items: PendingAttachment[]) => {
    items.forEach((item) => {
      if (item.preview) URL.revokeObjectURL(item.preview)
    })
  }, [])

  const addFiles = useCallback((files: File[]) => {
    if (files.length === 0) return

    const seen = new Set(
      attachmentsRef.current.map((item) => `${item.file.name}::${item.file.size}`),
    )
    const valid: PendingAttachment[] = []
    for (const file of files) {
      const key = `${file.name}::${file.size}`
      // Same name + size means the same file arriving from a duplicated
      // paste/drop event — skip it instead of attaching twice.
      if (seen.has(key)) continue
      seen.add(key)

      const validation = validateFile(file)
      if (!validation.valid) {
        toast.error(validation.error)
        continue
      }

      valid.push({
        id: createAttachmentId(),
        file,
        preview: file.type.startsWith('image/') ? URL.createObjectURL(file) : undefined,
        status: 'pending',
        progress: 0,
      })
    }

    if (valid.length === 0) return

    if (attachmentsRef.current.length + valid.length > MAX_FILES_PER_MESSAGE) {
      releasePreviews(valid)
      toast.error(`Maximum ${MAX_FILES_PER_MESSAGE} files per message`)
      return
    }

    commit([...attachmentsRef.current, ...valid])
  }, [commit, releasePreviews])

  const removeAttachment = useCallback((id: string) => {
    const target = attachmentsRef.current.find((item) => item.id === id)
    if (!target) return
    if (target.preview) URL.revokeObjectURL(target.preview)
    commit(attachmentsRef.current.filter((item) => item.id !== id))
  }, [commit])

  const uploadAll = useCallback(async (): Promise<UploadResultDto[]> => {
    if (uploadingRef.current) {
      return attachmentsRef.current
        .filter((item) => item.status === 'done' && item.result)
        .map((item) => item.result!)
    }

    const pending = attachmentsRef.current.filter((item) => item.status === 'pending')
    if (pending.length === 0) {
      return attachmentsRef.current
        .filter((item) => item.status === 'done' && item.result)
        .map((item) => item.result!)
    }

    const pendingIds = new Set(pending.map((item) => item.id))
    uploadingRef.current = true
    commit(attachmentsRef.current.map((item) =>
      pendingIds.has(item.id) ? { ...item, status: 'uploading', progress: 0 } : item))

    try {
      const { data, errors } = await uploadService.uploadFiles(
        pending.map((item) => item.file),
        (percentage) => {
          commit(attachmentsRef.current.map((item) =>
            pendingIds.has(item.id) ? { ...item, progress: percentage } : item))
        },
      )

      const resultsById = new Map<string, UploadResultDto>()
      pending.forEach((item, index) => {
        const result = data[index]
        if (result) resultsById.set(item.id, result)
      })

      const errorsByFile = new Map<string, string>()
      errors.forEach((error) => {
        const separator = error.indexOf(':')
        if (separator > 0) {
          errorsByFile.set(error.slice(0, separator).trim(), error.slice(separator + 1).trim())
        }
      })

      commit(attachmentsRef.current.map((item) => {
        if (!pendingIds.has(item.id)) return item
        const result = resultsById.get(item.id)
        return result
          ? { ...item, status: 'done', result, progress: 100 }
          : { ...item, status: 'error', error: errorsByFile.get(item.file.name) ?? 'Upload failed' }
      }))

      errors.forEach((error) => toast.error(error))
      return data
    } catch {
      commit(attachmentsRef.current.map((item) =>
        pendingIds.has(item.id)
          ? { ...item, status: 'error', error: 'Upload failed' }
          : item))
      toast.error('Upload failed')
      return []
    } finally {
      uploadingRef.current = false
    }
  }, [commit])

  const clearAll = useCallback(() => {
    releasePreviews(attachmentsRef.current)
    commit([])
  }, [commit, releasePreviews])

  useEffect(() => () => releasePreviews(attachmentsRef.current), [releasePreviews])

  const hasAttachments = attachments.length > 0
  const isUploading = attachments.some((item) => item.status === 'uploading')
  const allDone = attachments.length > 0 && attachments.every((item) => item.status === 'done')
  const completedResults = attachments
    .filter((item) => item.status === 'done' && item.result)
    .map((item) => item.result!)

  return {
    attachments,
    addFiles,
    removeAttachment,
    uploadAll,
    clearAll,
    hasAttachments,
    isUploading,
    allDone,
    completedResults,
  }
}
