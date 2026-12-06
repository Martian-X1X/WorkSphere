namespace WorkHub.Application.DTOs.Upload;

public record UploadResultDto(
    string Url,
    string FileName,
    string ContentType,
    long FileSizeBytes);
