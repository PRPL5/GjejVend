using GjejVend.Infrastructure.Listings;
using Microsoft.Extensions.DependencyInjection;

namespace GjejVend.Application.Listings;

public static class ListingsModule
{
    public static IServiceCollection AddListings(this IServiceCollection services) =>
        services
            .AddListingsInfrastructure()
            .AddScoped<IProviderService, ProviderService>()
            .AddScoped<IListingOwnership, ListingOwnership>()
            .AddScoped<IParkingLocationFactory, ParkingLocationFactory>()
            .AddScoped<IListingService, ListingService>()
            .AddScoped<IScheduleService, ScheduleService>()
            .AddScoped<IRateService, RateService>()
            .AddScoped<IPricingQuery, PricingQuery>()
            .AddScoped<IOccupancyService, OccupancyService>()
            .AddScoped<ISearchService, SearchService>()
            .AddScoped<ISpaceService, SpaceService>()
            .AddScoped<IFeatureService, FeatureService>()
            .AddScoped<IPhotoService, PhotoService>()
            .AddScoped<IListingReviewService, ListingReviewService>()
            .AddScoped<IListingModeration, ListingModeration>()
            .AddScoped<IAvailabilityService, AvailabilityService>();
}
