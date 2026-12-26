using System.Net.Http.Json;
using System.Text.Json;
using DotNet.Testcontainers.Builders;
using DotNet.Testcontainers.Containers;
using GjejVend.Infrastructure.Bookings;

namespace GjejVend.Infrastructure.IntegrationTests;

public sealed class SmtpNotificationSenderTests : IAsyncLifetime
{
    private readonly IContainer _mailpit = new ContainerBuilder()
        .WithImage("axllent/mailpit:latest")
        .WithPortBinding(1025, true)
        .WithPortBinding(8025, true)
        .WithWaitStrategy(Wait.ForUnixContainer().UntilHttpRequestIsSucceeded(r => r.ForPort(8025).ForPath("/livez")))
        .Build();

    public Task InitializeAsync() => _mailpit.StartAsync();

    public Task DisposeAsync() => _mailpit.DisposeAsync().AsTask();

    [Fact]
    public async Task Email_is_delivered_over_smtp_with_albanian_letters_intact()
    {
        var sender = new SmtpNotificationSender(new EmailSettings
        {
            Host = _mailpit.Hostname,
            Port = _mailpit.GetMappedPublicPort(1025),
            From = "no-reply@gjejvend.test",
        });

        await sender.SendEmailAsync("driver@example.test", "Rezervimi u konfirmua", "Bileta është gati.", CancellationToken.None);

        using var http = new HttpClient { BaseAddress = new Uri($"http://{_mailpit.Hostname}:{_mailpit.GetMappedPublicPort(8025)}") };
        var list = await http.GetFromJsonAsync<JsonElement>("/api/v1/messages");
        var summary = Assert.Single(list.GetProperty("messages").EnumerateArray());
        var message = await http.GetFromJsonAsync<JsonElement>($"/api/v1/message/{summary.GetProperty("ID").GetString()}");

        Assert.Equal("Rezervimi u konfirmua", message.GetProperty("Subject").GetString());
        Assert.Equal("no-reply@gjejvend.test", message.GetProperty("From").GetProperty("Address").GetString());
        Assert.Equal("GjejVend", message.GetProperty("From").GetProperty("Name").GetString());
        Assert.Equal("driver@example.test", message.GetProperty("To")[0].GetProperty("Address").GetString());
        Assert.Contains("Bileta është gati.", message.GetProperty("Text").GetString());
    }
}
