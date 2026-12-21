using Microsoft.Extensions.DependencyInjection;

namespace GjejVend.Infrastructure.Listings;

public static class ListingsInfrastructure
{
    public static IServiceCollection AddListingsInfrastructure(this IServiceCollection services) =>
        services
            .AddScoped<IProviderRepository, ProviderRepository>()
            .AddScoped<IListingRepository, ListingRepository>()
            .AddScoped<IScheduleRepository, ScheduleRepository>()
            .AddScoped<IRateRepository, RateRepository>()
            .AddScoped<ISearchRepository, SearchRepository>()
            .AddScoped<ISpaceRepository, SpaceRepository>()
            .AddScoped<IFeatureRepository, FeatureRepository>()
            .AddScoped<IPhotoRepository, PhotoRepository>()
            .AddScoped<IReviewRepository, ReviewRepository>()
            .AddScoped<IAvailabilityRepository, AvailabilityRepository>();
}
