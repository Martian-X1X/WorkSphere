using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using WorkHub.Application.DTOs.Common;
using WorkHub.Application.DTOs.Upload;
using WorkHub.Application.Interfaces;
using WorkHub.Application.Services;

namespace WorkHub.API.Controllers;

[ApiController]
[Route("api/upload")]
[Produces("application/json")]
[Authorize]
public class UploadController : ControllerBase
{
    private const long MaxRequestBytes = 260L * 1024 * 1024;

    private readonly IStorageService _storage;
    private readonly ICurrentUserService _currentUser;
    private readonly ILogger<UploadController> _logger;

    public UploadController(
        IStorageService storage,
        ICurrentUserService currentUser,
        ILogger<UploadController> logger)
    {
        _storage = storage;
        _currentUser = currentUser;
        _logger = logger;
    }

    /// <summary>
    /// Upload one or more files. Maximum 10 files, 25 MB each.
    /// Returns successful uploads plus per-file validation errors.
    /// </summary>
    [HttpPost]
    [RequestSizeLimit(MaxRequestBytes)]
    [RequestFormLimits(MultipartBodyLengthLimit = MaxRequestBytes)]
    [ProducesResponseType(typeof(ApiResponse<List<UploadResultDto>>), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    public async Task<IActionResult> Upload(
        [FromForm] List<IFormFile>? files,
        CancellationToken ct)
    {
        if (files is null || files.Count == 0)
            return BadRequest(ApiResponse<List<UploadResultDto>>.Fail("No files provided."));

        if (files.Count > FileValidator.MaxFilesPerRequest)
            return BadRequest(ApiResponse<List<UploadResultDto>>.Fail(
                $"Maximum {FileValidator.MaxFilesPerRequest} files per upload."));

        var organizationId = _currentUser.OrganizationId;
        if (organizationId == Guid.Empty)
            return Unauthorized(ApiResponse<List<UploadResultDto>>.Fail(
                "Organization context is missing."));

        var results = new List<UploadResultDto>();
        var errors = new List<string>();

        foreach (var file in files)
        {
            var validation = FileValidator.Validate(file.FileName, file.ContentType, file.Length);
            if (!validation.IsValid)
            {
                errors.Add($"{file.FileName}: {validation.Error}");
                continue;
            }

            try
            {
                await using var stream = file.OpenReadStream();

                var stored = await _storage.SaveAsync(
                    stream,
                    file.FileName,
                    file.ContentType,
                    organizationId.ToString("N"),
                    ct);

                results.Add(new UploadResultDto(
                    stored.Url,
                    stored.FileName,
                    stored.ContentType,
                    stored.FileSizeBytes));

                _logger.LogInformation(
                    "[Upload] User={UserId} Org={OrgId} File={FileName}",
                    _currentUser.UserId,
                    organizationId,
                    stored.FileName);
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "[Upload] Failed for {FileName}", file.FileName);
                errors.Add($"{file.FileName}: Upload failed.");
            }
        }

        var response = ApiResponse<List<UploadResultDto>>.Ok(
            results,
            errors.Count == 0 ? "Files uploaded." : "Some files could not be uploaded.");

        response.Errors = errors;
        return Ok(response);
    }
}
