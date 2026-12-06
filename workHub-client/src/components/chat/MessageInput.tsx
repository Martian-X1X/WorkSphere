import { useEffect, useRef, useState, type ChangeEvent, type KeyboardEvent } from 'react'
import { useDropzone } from 'react-dropzone'
import { Paperclip, Send, Smile } from 'lucide-react'

import { cn } from '@/utils'
import type { Message } from '@/types/chat'
import type { PendingAttachment, UploadResultDto } from '@/types/upload'
import { AttachmentPreview } from './AttachmentPreview'
import { EmojiPickerPopover } from './EmojiPickerPopover'

interface MessageInputProps {
  onSend: (
    content: string,
    attachments: UploadResultDto[],
    parentMessageId?: string,
  ) => Promise<void> | void
  replyTo?: Message | null
  onCancelReply?: () => void
  disabled?: boolean
  placeholder?: string
  onKeyActivity?: () => void
  onStopTyping?: () => void
  attachments: PendingAttachment[]
  onAddFiles: (files: File[]) => void
  onRemoveFile: (id: string) => void
  onUploadAll: () => Promise<UploadResultDto[]>
  isUploading: boolean
}

export function MessageInput({
  onSend,
  replyTo,
  onCancelReply,
  disabled,
  placeholder = 'Write a message...',
  onKeyActivity,
  onStopTyping,
  attachments,
  onAddFiles,
  onRemoveFile,
  onUploadAll,
  isUploading,
}: MessageInputProps) {
  const [value, setValue] = useState('')
  const [showEmoji, setShowEmoji] = useState(false)
  const inputRef = useRef<HTMLTextAreaElement>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (replyTo) inputRef.current?.focus()
  }, [replyTo])

  useEffect(() => {
    const element = inputRef.current
    if (!element) return
    element.style.height = 'auto'
    element.style.height = `${Math.min(element.scrollHeight, 160)}px`
  }, [value])

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    noClick: true,
    noKeyboard: true,
    noDragEventsBubbling: true,
    onDrop: (accepted, _rejected, event) => {
      // Pasting is handled by the textarea's onPaste. react-dropzone also
      // surfaces clipboard files through this callback, so only attach on a
      // real drag-drop to avoid adding the same file twice.
      if (event.type === 'drop') onAddFiles(accepted)
    },
  })

  const handlePaperclipClick = () => fileInputRef.current?.click()

  const handleFileInputChange = (event: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files ?? [])
    if (files.length > 0) onAddFiles(files)
    // Reset so selecting the same file again still fires onChange.
    event.target.value = ''
  }

  const submit = async () => {
    const content = value.trim()
    if ((!content && attachments.length === 0) || disabled || isUploading) return

    onStopTyping?.()
    const uploaded = await onUploadAll()
    await onSend(content, uploaded, replyTo?.id)

    setValue('')
    setShowEmoji(false)
    onCancelReply?.()
    inputRef.current?.focus()
  }

  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault()
      void submit()
    }
  }

  const insertEmoji = (emoji: string) => {
    const element = inputRef.current
    setShowEmoji(false)

    if (!element) {
      setValue((current) => current + emoji)
      onKeyActivity?.()
      return
    }

    const start = element.selectionStart ?? value.length
    const end = element.selectionEnd ?? value.length
    setValue(value.slice(0, start) + emoji + value.slice(end))
    onKeyActivity?.()

    setTimeout(() => {
      element.selectionStart = element.selectionEnd = start + emoji.length
      element.focus()
    }, 0)
  }

  const hasContent = value.trim().length > 0 || attachments.length > 0

  return (
    <div
      {...getRootProps()}
      className={cn(
        'relative border-t border-surface-800 bg-surface-900 px-4 py-3 transition-colors',
        isDragActive && 'bg-primary-950/30',
      )}
    >
      {/* Dropzone input (drag-and-drop only) */}
      <input {...getInputProps()} />

      {/* Dedicated input for the paperclip button — dropzone's open() is
          unreliable with noClick/noKeyboard, so trigger this directly. */}
      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept="image/*,.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.csv,.zip,.mp4,.webm"
        className="hidden"
        onChange={handleFileInputChange}
      />

      {isDragActive && (
        <div className="pointer-events-none absolute inset-2 z-20 flex items-center
                        justify-center rounded-xl border-2 border-dashed
                        border-primary-400 bg-surface-950/80 backdrop-blur-sm">
          <div className="text-center">
            <Paperclip className="mx-auto mb-2 h-8 w-8 text-primary-400" />
            <p className="text-sm font-medium text-primary-300">Drop files to attach</p>
            <p className="text-xs text-surface-400">Max 10 files · 25 MB each</p>
          </div>
        </div>
      )}

      <AttachmentPreview attachments={attachments} onRemove={onRemoveFile} />

      <div className="flex items-end gap-2 rounded-xl border border-surface-700
                      bg-surface-800 px-3 py-2 focus-within:border-primary-500/60">
        <button
          type="button"
          onClick={handlePaperclipClick}
          title="Attach files"
          aria-label="Attach files"
          data-testid="attach-button"
          className="rounded p-1 text-surface-400 transition-colors hover:text-surface-100"
        >
          <Paperclip className="h-5 w-5" />
        </button>

        <textarea
          ref={inputRef}
          rows={1}
          data-testid="message-input"
          value={value}
          disabled={disabled || isUploading}
          placeholder={placeholder}
          onChange={(event) => {
            setValue(event.target.value)
            if (event.target.value.trim()) onKeyActivity?.()
            else onStopTyping?.()
          }}
          onKeyDown={handleKeyDown}
          onPaste={(event) => {
            const files = Array.from(event.clipboardData.files)
            if (files.length === 0) return
            event.preventDefault()
            onAddFiles(files)
          }}
          className="min-h-[28px] max-h-40 flex-1 resize-none bg-transparent py-1
                     text-sm text-surface-100 outline-none placeholder:text-surface-500"
        />

        <div className="relative">
          <button
            type="button"
            onClick={() => setShowEmoji((open) => !open)}
            title="Add emoji"
            aria-label="Add emoji"
            className="rounded p-1 text-surface-400 transition-colors hover:text-surface-100"
          >
            <Smile className="h-5 w-5" />
          </button>
          {showEmoji && (
            <EmojiPickerPopover onSelect={insertEmoji} onClose={() => setShowEmoji(false)} />
          )}
        </div>

        <button
          type="button"
          onClick={() => { void submit() }}
          data-testid="send-button"
          disabled={!hasContent || disabled || isUploading}
          className="rounded-lg bg-primary-600 p-2 text-white transition-colors
                     hover:bg-primary-500 disabled:cursor-not-allowed disabled:opacity-40"
          title="Send"
          aria-label="Send message"
        >
          <Send className="h-4 w-4" />
        </button>
      </div>

      <p className="mt-1.5 px-1 text-[10px] text-surface-600">
        Enter to send · Shift + Enter for a new line · Paste or drag files to attach
      </p>
    </div>
  )
}
