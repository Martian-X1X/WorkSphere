using WorkHub.Application.Interfaces;
using WorkHub.Application.Services;

namespace WorkHub.API.Storage;

public sealed class LocalStorageService : IStorageService
{
    private const string UploadsFolder = "uploads";

    private readonly IWebHostEnvironment _environment;
    private readonly ILogger<LocalStorageService> _logger;
    private readonly string? _baseUrl;

    public LocalStorageService(
        IWebHostEnvironment environment,
        ILogger<LocalStorageService> logger,
        IConfiguration configuration)
    {
        _environment = environment;
        _logger = logger;
        _baseUrl = configuration["App:BaseUrl"];
    }

    public async Task<StorageResult> SaveAsync(
        Stream stream,
        string fileName,
        string contentType,
        string orgId,
        CancellationToken ct = default)
    {
        ArgumentNullException.ThrowIfNull(stream);

        if (!Guid.TryParse(orgId, out var organizationId))
            throw new ArgumentException("Invalid organization identifier.", nameof(orgId));

        var safeName = FileValidator.Sanitize(fileName);
        var uniqueName = $"{Guid.NewGuid():N}_{safeName}";
        var timestamp = DateTime.UtcNow;
        var segments = new[]
        {
            UploadsFolder,
            organizationId.ToString("N"),
            timestamp.Year.ToString(),
            timestamp.Month.ToString("D2"),
            uniqueName,
        };

        var rootPath = GetWebRootPath();
        var fullPath = Path.GetFullPath(
            Path.Combine(rootPath, Path.Combine(segments)));

        EnsureInsideRoot(rootPath, fullPath);
        Directory.CreateDirectory(Path.GetDirectoryName(fullPath)!);

        await using (var fileStream = new FileStream(
            fullPath,
            FileMode.CreateNew,
            FileAccess.Write,
            FileShare.None,
            81920,
            FileOptions.Asynchronous | FileOptions.SequentialScan))
        {
            await stream.CopyToAsync(fileStream, ct);
            var sizeBytes = fileStream.Length;
            var fileKey = string.Join('/', segments);
            var publicUrl = BuildPublicUrl(segments);

            _logger.LogInformation(
                "[Upload] Saved {FileName} to {FileKey} ({Size} bytes)",
                uniqueName, fileKey, sizeBytes);

            return new StorageResult(
                Url: publicUrl,
                FileKey: fileKey,
                FileName: safeName,
                ContentType: contentType,
                FileSizeBytes: sizeBytes);
        }
    }

    public Task DeleteAsync(string fileKey, CancellationToken ct = default)
    {
        ct.ThrowIfCancellationRequested();

        if (string.IsNullOrWhiteSpace(fileKey))
            return Task.CompletedTask;

        var rootPath = GetWebRootPath();
        var fullPath = Path.GetFullPath(
            Path.Combine(rootPath, fileKey.Replace('/', Path.DirectorySeparatorChar)));

        if (!fullPath.StartsWith(rootPath + Path.DirectorySeparatorChar,
                StringComparison.OrdinalIgnoreCase))
        {
            _logger.LogWarning("[Upload] Refused to delete file outside uploads root: {FileKey}", fileKey);
            return Task.CompletedTask;
        }

        if (File.Exists(fullPath))
        {
            File.Delete(fullPath);
            _logger.LogInformation("[Upload] Deleted {FileKey}", fileKey);
        }

        return Task.CompletedTask;
    }

    private string GetWebRootPath() => Path.GetFullPath(
        _environment.WebRootPath ?? Path.Combine(_environment.ContentRootPath, "wwwroot"));

    private static void EnsureInsideRoot(string rootPath, string fullPath)
    {
        if (!fullPath.StartsWith(rootPath + Path.DirectorySeparatorChar,
                StringComparison.OrdinalIgnoreCase))
            throw new InvalidOperationException("Resolved upload path is outside the web root.");
    }

    private string BuildPublicUrl(IReadOnlyList<string> segments)
    {
        var urlPath = string.Join('/', segments.Take(segments.Count - 1))
                      + "/" + Uri.EscapeDataString(segments[^1]);

        return string.IsNullOrWhiteSpace(_baseUrl)
            ? $"/{urlPath}"
            : $"{_baseUrl.TrimEnd('/')}/{urlPath}";
    }
}
