namespace WorkHub.Application.Interfaces;

public interface IStorageService
{
    /// <summary>
    /// Save a file stream and return its public URL and deletion key.
    /// </summary>
    Task<StorageResult> SaveAsync(
        Stream stream,
        string fileName,
        string contentType,
        string orgId,
        CancellationToken ct = default);

    /// <summary>
    /// Delete a file by its stored path/key.
    /// </summary>
    Task DeleteAsync(string fileKey, CancellationToken ct = default);
}

public record StorageResult(
    string Url,
    string FileKey,
    string FileName,
    string ContentType,
    long FileSizeBytes);
