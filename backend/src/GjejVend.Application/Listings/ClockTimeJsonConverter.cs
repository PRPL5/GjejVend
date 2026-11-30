using System.Globalization;
using System.Text.Json;
using System.Text.Json.Serialization;

namespace GjejVend.Application.Listings;

/// <summary>
/// Reads opening times as "07:00" (what a time input sends) or "07:00:00", and writes "07:00".
/// The default TimeOnly converter accepts only "07:00:00".
/// </summary>
public sealed class ClockTimeJsonConverter : JsonConverter<TimeOnly>
{
    private static readonly string[] Formats = ["HH:mm", "HH:mm:ss"];

    public override TimeOnly Read(ref Utf8JsonReader reader, Type typeToConvert, JsonSerializerOptions options)
    {
        var text = reader.GetString();
        return TimeOnly.TryParseExact(text, Formats, CultureInfo.InvariantCulture, DateTimeStyles.None, out var time)
            ? time
            : throw new JsonException($"'{text}' is not a time. Use HH:mm, for example 07:00.");
    }

    public override void Write(Utf8JsonWriter writer, TimeOnly value, JsonSerializerOptions options) =>
        writer.WriteStringValue(value.ToString("HH:mm", CultureInfo.InvariantCulture));
}
