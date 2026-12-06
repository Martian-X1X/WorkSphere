import {
  AlertCircle, CheckCircle2, File, FileArchive, FileSpreadsheet,
  FileText, FileVideo, Loader2, X,
} from 'lucide-react'

import { formatFileSize, getFileKind } from '@/lib/uploadConfig'
import { cn } from '@/utils'
import type { PendingAttachment } from '@/types/upload'

interface AttachmentPreviewProps {
  attachments: PendingAttachment[]
  onRemove: (id: string) => void
}

export function AttachmentPreview({ attachments, onRemove }: AttachmentPreviewProps) {
  if (attachments.length === 0) return null

  return (
    <div
      data-testid="attachment-preview"
      className="flex flex-wrap gap-2 border-t border-surface-800 bg-surface-950/40 px-4 py-2"
    >
      {attachments.map((attachment) => (
        <AttachmentChip
          key={attachment.id}
          attachment={attachment}
          onRemove={onRemove}
        />
      ))}
    </div>
  )
}

function AttachmentChip({
  attachment,
  onRemove,
}: {
  attachment: PendingAttachment
  onRemove: (id: string) => void
}) {
  const isImage = getFileKind(attachment.file.type) === 'image'

  return (
    <div
      data-testid="attachment-preview-item"
      className={cn(
        'group relative flex items-center gap-2 overflow-hidden rounded-xl border min-w-[160px]',
        'bg-surface-800',
        attachment.status === 'error'
          ? 'border-red-500/60'
          : 'border-surface-700',
        isImage ? 'p-0' : 'px-3 py-2 pr-7',
      )}
    >
      {isImage && attachment.preview ? (
        <div className="relative h-16 w-16">
          <img
            src={attachment.preview}
            alt={attachment.file.name}
            className="h-full w-full object-cover"
          />
          {attachment.status === 'uploading' && (
            <>
              <div className="absolute inset-0 flex items-center justify-center bg-black/40">
                <span className="text-[10px] font-bold text-white">{attachment.progress}%</span>
              </div>
              <div
                className="absolute bottom-0 left-0 h-1 bg-primary-400 transition-all duration-200"
                style={{ width: `${attachment.progress}%` }}
              />
            </>
          )}
        </div>
      ) : (
        <>
          <FileIcon contentType={attachment.file.type} />
          <div className="max-w-[120px]">
            <p className="truncate text-xs font-medium text-surface-100">
              {attachment.file.name}
            </p>
            <p className="text-[10px] text-surface-400">
              {formatFileSize(attachment.file.size)}
              {attachment.status === 'uploading' && ` · ${attachment.progress}%`}
            </p>
          </div>
          <div
            className="absolute bottom-0 left-0 h-1 bg-primary-400 transition-all duration-200"
            style={{ width: attachment.status === 'uploading' ? `${attachment.progress}%` : '0%' }}
          />
        </>
      )}

      <div className="absolute left-1 top-1">
        {attachment.status === 'uploading' && (
          <Loader2 className="h-3 w-3 animate-spin text-white drop-shadow" />
        )}
        {attachment.status === 'done' && (
          <CheckCircle2 className="h-3 w-3 text-emerald-400 drop-shadow" />
        )}
        {attachment.status === 'error' && (
          <span title={attachment.error}>
            <AlertCircle className="h-3 w-3 text-red-400 drop-shadow" />
          </span>
        )}
      </div>

      {attachment.status !== 'uploading' && (
        <button
          type="button"
          onClick={() => onRemove(attachment.id)}
          aria-label={`Remove ${attachment.file.name}`}
          title="Remove attachment"
          className="absolute right-1 top-1 flex h-4 w-4 items-center justify-center
                     rounded-full bg-surface-950/80 text-white opacity-0
                     transition-opacity group-hover:opacity-100 focus:opacity-100"
        >
          <X className="h-2.5 w-2.5" />
        </button>
      )}
    </div>
  )
}

function FileIcon({ contentType }: { contentType: string }) {
  const className = 'h-7 w-7 flex-shrink-0'

  switch (getFileKind(contentType)) {
    case 'image':
      return <FileText className={cn(className, 'text-primary-400')} />
    case 'video':
      return <FileVideo className={cn(className, 'text-purple-400')} />
    case 'spreadsheet':
      return <FileSpreadsheet className={cn(className, 'text-emerald-400')} />
    case 'document':
      return <FileText className={cn(className, 'text-blue-400')} />
    case 'archive':
      return <FileArchive className={cn(className, 'text-amber-400')} />
    default:
      return <File className={cn(className, 'text-surface-400')} />
  }
}
