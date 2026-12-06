namespace WorkHub.Application.Services;

public static class FileValidator
{
    private static readonly IReadOnlyDictionary<string, IReadOnlySet<string>> ExtensionContentTypes =
        new Dictionary<string, IReadOnlySet<string>>(StringComparer.OrdinalIgnoreCase)
        {
            [".jpg"] = MimeTypes("image/jpeg"),
            [".jpeg"] = MimeTypes("image/jpeg"),
            [".png"] = MimeTypes("image/png"),
            [".gif"] = MimeTypes("image/gif"),
            [".webp"] = MimeTypes("image/webp"),
            [".svg"] = MimeTypes("image/svg+xml"),
            [".pdf"] = MimeTypes("application/pdf"),
            [".doc"] = MimeTypes("application/msword"),
            [".docx"] = MimeTypes("application/vnd.openxmlformats-officedocument.wordprocessingml.document"),
            [".xls"] = MimeTypes("application/vnd.ms-excel"),
            [".xlsx"] = MimeTypes("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"),
            [".ppt"] = MimeTypes("application/vnd.ms-powerpoint"),
            [".pptx"] = MimeTypes("application/vnd.openxmlformats-officedocument.presentationml.presentation"),
            [".txt"] = MimeTypes("text/plain"),
            [".csv"] = MimeTypes("text/csv", "application/vnd.ms-excel"),
            [".md"] = MimeTypes("text/markdown", "text/plain"),
            [".zip"] = MimeTypes("application/zip", "application/x-zip-compressed"),
            [".mp4"] = MimeTypes("video/mp4"),
            [".webm"] = MimeTypes("video/webm"),
        };

    private static readonly HashSet<string> AllowedContentTypes =
        ExtensionContentTypes.Values
            .SelectMany(types => types)
            .ToHashSet(StringComparer.OrdinalIgnoreCase);

    public const long MaxFileSizeBytes = 25L * 1024 * 1024;
    public const int MaxFilesPerRequest = 10;

    private static IReadOnlySet<string> MimeTypes(params string[] types) =>
        new HashSet<string>(types, StringComparer.OrdinalIgnoreCase);

    public static ValidationResult Validate(string fileName, string contentType, long sizeBytes)
    {
        if (string.IsNullOrWhiteSpace(fileName))
            return ValidationResult.Fail("File name is required.");

        if (sizeBytes <= 0)
            return ValidationResult.Fail("File is empty.");

        if (sizeBytes > MaxFileSizeBytes)
            return ValidationResult.Fail(
                $"File exceeds the 25 MB limit ({sizeBytes / 1024 / 1024} MB).");

        var extension = Path.GetExtension(fileName);
        if (string.IsNullOrWhiteSpace(extension) ||
            !ExtensionContentTypes.TryGetValue(extension, out var allowedTypes))
            return ValidationResult.Fail($"File type '{extension}' is not allowed.");

        var mediaType = contentType?.Split(';', 2)[0].Trim() ?? string.Empty;
        if (!AllowedContentTypes.Contains(mediaType))
            return ValidationResult.Fail($"Content type '{mediaType}' is not allowed.");

        if (!allowedTypes.Contains(mediaType))
            return ValidationResult.Fail(
                $"Content type '{mediaType}' does not match the '{extension}' file extension.");

        return ValidationResult.Ok();
    }

    public static string Sanitize(string fileName)
    {
        var name = Path.GetFileName(fileName ?? string.Empty);
        if (string.IsNullOrWhiteSpace(name))
            return "file";

        var invalid = Path.GetInvalidFileNameChars()
            .Concat(new[] { '\\', '/' })
            .Distinct();

        foreach (var character in invalid)
            name = name.Replace(character, '_');

        name = name.Trim().TrimEnd('.');
        if (name.Length == 0 || name is "." or "..")
            return "file";

        const int maxLength = 200;
        var extension = Path.GetExtension(name);
        var stem = Path.GetFileNameWithoutExtension(name);

        if (stem.Length + extension.Length > maxLength)
            stem = stem[..Math.Max(0, maxLength - extension.Length)];

        return stem.Length == 0 ? $"file{extension}" : stem + extension;
    }
}

public record ValidationResult(bool IsValid, string? Error)
{
    public static ValidationResult Ok() => new(true, null);
    public static ValidationResult Fail(string error) => new(false, error);
}
