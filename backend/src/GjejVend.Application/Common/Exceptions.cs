namespace GjejVend.Application.Common;

public sealed class NotFoundException(string message) : Exception(message);

public sealed class ForbiddenException(string message) : Exception(message);

public sealed class BusinessRuleException(string message) : Exception(message);
