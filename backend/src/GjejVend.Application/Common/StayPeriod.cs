namespace GjejVend.Application.Common;

public static class StayPeriod
{
    public static readonly TimeSpan Max = TimeSpan.FromDays(366);

    public static void Require(DateTimeOffset startsAt, DateTimeOffset endsAt)
    {
        if (endsAt <= startsAt)
            throw new BusinessRuleException("The stay must end after it starts.");
        if (endsAt - startsAt > Max)
            throw new BusinessRuleException($"The stay can be at most {Max.Days} days.");
    }
}
