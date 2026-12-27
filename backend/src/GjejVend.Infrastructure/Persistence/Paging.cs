using Microsoft.EntityFrameworkCore;

namespace GjejVend.Infrastructure.Persistence;

public sealed record PageRequest
{
    public const int DefaultPageSize = 20;
    public const int MaxPageSize = 200;
    private const int MaxPage = 1_000_000;

    private readonly int _page = 1;
    private readonly int _pageSize = DefaultPageSize;

    public int Page
    {
        get => _page;
        init => _page = Math.Clamp(value, 1, MaxPage);
    }

    public int PageSize
    {
        get => _pageSize;
        init => _pageSize = Math.Clamp(value, 1, MaxPageSize);
    }

    public int GetOffset() => (Page - 1) * PageSize;
}

public sealed record PagedResult<T>(IReadOnlyList<T> Items, int Page, int PageSize, int Total)
{
    public PagedResult<TOut> Map<TOut>(Func<T, TOut> map) => new(Items.Select(map).ToList(), Page, PageSize, Total);
}

public static class QueryablePaging
{
    public static async Task<PagedResult<T>> ToPageAsync<T>(this IOrderedQueryable<T> query, PageRequest paging, CancellationToken ct) =>
        await query.ToPageAsync(items => items, paging, ct);

    public static async Task<PagedResult<TOut>> ToPageAsync<T, TOut>(
        this IOrderedQueryable<T> query, Func<IQueryable<T>, IQueryable<TOut>> project, PageRequest paging, CancellationToken ct)
    {
        var total = await query.CountAsync(ct);
        var items = await project(query.Skip(paging.GetOffset()).Take(paging.PageSize)).ToListAsync(ct);
        return new PagedResult<TOut>(items, paging.Page, paging.PageSize, total);
    }
}
