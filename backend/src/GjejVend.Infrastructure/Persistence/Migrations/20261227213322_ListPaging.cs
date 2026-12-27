using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace GjejVend.Infrastructure.Persistence.Migrations
{
    public partial class ListPaging : Migration
    {
            protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropIndex(
                name: "ix_payments_customer_id",
                table: "payments");

            migrationBuilder.CreateIndex(
                name: "ix_payments_customer_id_paid_at",
                table: "payments",
                columns: new[] { "customer_id", "paid_at" });

            migrationBuilder.CreateIndex(
                name: "ix_audit_logs_created_at",
                table: "audit_logs",
                column: "created_at");

            migrationBuilder.Sql("DROP FUNCTION public.search_parking(double precision, double precision, double precision, timestamptz, timestamptz, text, numeric, integer);");
            migrationBuilder.Sql("""
                CREATE FUNCTION public.search_parking(
                    p_latitude double precision,
                    p_longitude double precision,
                    p_radius_m double precision,
                    p_starts_at timestamptz DEFAULT NULL,
                    p_ends_at timestamptz DEFAULT NULL,
                    p_vehicle_type text DEFAULT NULL,
                    p_max_hourly_rate numeric DEFAULT NULL,
                    p_limit integer DEFAULT 50,
                    p_offset integer DEFAULT 0,
                    p_min_latitude double precision DEFAULT NULL,
                    p_min_longitude double precision DEFAULT NULL,
                    p_max_latitude double precision DEFAULT NULL,
                    p_max_longitude double precision DEFAULT NULL)
                RETURNS TABLE (
                    location_id uuid,
                    name text,
                    slug text,
                    address_line text,
                    neighbourhood text,
                    latitude numeric,
                    longitude numeric,
                    distance_m double precision,
                    parking_type text,
                    inventory_mode text,
                    hourly_rate numeric,
                    daily_rate numeric,
                    currency char(3),
                    is_open boolean,
                    free_capacity integer,
                    rating_average numeric,
                    rating_count integer,
                    total_count integer)
                LANGUAGE sql STABLE SET search_path = public, extensions AS $$
                    SELECT
                        page.id,
                        page.name,
                        page.slug,
                        page.address_line,
                        page.neighbourhood,
                        page.latitude,
                        page.longitude,
                        page.meters,
                        page.parking_type,
                        page.inventory_mode,
                        page.hourly_rate,
                        page.daily_rate,
                        page.currency,
                        CASE WHEN p_starts_at IS NOT NULL THEN public.location_is_open(page.id, p_starts_at, p_ends_at) END,
                        CASE WHEN p_starts_at IS NOT NULL THEN public.location_free_capacity(page.id, p_starts_at, p_ends_at) END,
                        page.rating_average,
                        page.rating_count,
                        page.matches
                    FROM (
                        SELECT
                            l.id,
                            l.name,
                            l.slug,
                            l.address_line,
                            l.neighbourhood,
                            l.latitude,
                            l.longitude,
                            ST_Distance(l.location, origin.point) AS meters,
                            l.parking_type,
                            l.inventory_mode,
                            rate.hourly_rate,
                            rate.daily_rate,
                            rate.currency,
                            l.rating_average,
                            l.rating_count,
                            (count(*) OVER ())::integer AS matches
                        FROM (SELECT ST_SetSRID(ST_MakePoint(p_longitude, p_latitude), 4326)::geography AS point) AS origin
                        JOIN public.parking_locations l ON ST_DWithin(l.location, origin.point, p_radius_m)
                        LEFT JOIN LATERAL (
                            SELECT r.hourly_rate, r.daily_rate, r.currency
                            FROM public.parking_rates r
                            WHERE r.location_id = l.id
                              AND tstzrange(r.valid_from, r.valid_to, '[)') @> coalesce(p_starts_at, now())
                            ORDER BY r.space_id NULLS FIRST, r.hourly_rate
                            LIMIT 1
                        ) AS rate ON true
                        WHERE l.deleted_at IS NULL
                          AND l.listing_status = 'published'
                          AND (p_min_latitude IS NULL OR l.latitude BETWEEN p_min_latitude AND p_max_latitude)
                          AND (p_min_longitude IS NULL OR l.longitude BETWEEN p_min_longitude AND p_max_longitude)
                          AND (p_max_hourly_rate IS NULL OR rate.hourly_rate <= p_max_hourly_rate)
                          AND (
                              p_vehicle_type IS NULL
                              OR NOT EXISTS (SELECT 1 FROM public.parking_location_vehicle_types v WHERE v.location_id = l.id)
                              OR EXISTS (SELECT 1 FROM public.parking_location_vehicle_types v WHERE v.location_id = l.id AND v.vehicle_type = p_vehicle_type))
                        ORDER BY meters, l.id
                        LIMIT p_limit OFFSET p_offset
                    ) AS page
                    ORDER BY page.meters, page.id;
                $$;
                """);
        }

            protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.Sql("DROP FUNCTION public.search_parking(double precision, double precision, double precision, timestamptz, timestamptz, text, numeric, integer, integer, double precision, double precision, double precision, double precision);");
            migrationBuilder.Sql("""
                CREATE FUNCTION public.search_parking(
                    p_latitude double precision,
                    p_longitude double precision,
                    p_radius_m double precision,
                    p_starts_at timestamptz DEFAULT NULL,
                    p_ends_at timestamptz DEFAULT NULL,
                    p_vehicle_type text DEFAULT NULL,
                    p_max_hourly_rate numeric DEFAULT NULL,
                    p_limit integer DEFAULT 50)
                RETURNS TABLE (
                    location_id uuid,
                    name text,
                    slug text,
                    address_line text,
                    neighbourhood text,
                    latitude numeric,
                    longitude numeric,
                    distance_m double precision,
                    parking_type text,
                    inventory_mode text,
                    hourly_rate numeric,
                    daily_rate numeric,
                    currency char(3),
                    is_open boolean,
                    free_capacity integer,
                    rating_average numeric,
                    rating_count integer)
                LANGUAGE sql STABLE SET search_path = public, extensions AS $$
                    SELECT
                        l.id,
                        l.name,
                        l.slug,
                        l.address_line,
                        l.neighbourhood,
                        l.latitude,
                        l.longitude,
                        ST_Distance(l.location, origin.point) AS distance_m,
                        l.parking_type,
                        l.inventory_mode,
                        rate.hourly_rate,
                        rate.daily_rate,
                        rate.currency,
                        CASE WHEN p_starts_at IS NOT NULL THEN public.location_is_open(l.id, p_starts_at, p_ends_at) END,
                        CASE WHEN p_starts_at IS NOT NULL THEN public.location_free_capacity(l.id, p_starts_at, p_ends_at) END,
                        l.rating_average,
                        l.rating_count
                    FROM (SELECT ST_SetSRID(ST_MakePoint(p_longitude, p_latitude), 4326)::geography AS point) AS origin
                    JOIN public.parking_locations l ON ST_DWithin(l.location, origin.point, p_radius_m)
                    LEFT JOIN LATERAL (
                        SELECT r.hourly_rate, r.daily_rate, r.currency
                        FROM public.parking_rates r
                        WHERE r.location_id = l.id
                          AND tstzrange(r.valid_from, r.valid_to, '[)') @> coalesce(p_starts_at, now())
                        ORDER BY r.space_id NULLS FIRST, r.hourly_rate
                        LIMIT 1
                    ) AS rate ON true
                    WHERE l.deleted_at IS NULL
                      AND l.listing_status = 'published'
                      AND (p_max_hourly_rate IS NULL OR rate.hourly_rate <= p_max_hourly_rate)
                      AND (
                          p_vehicle_type IS NULL
                          OR NOT EXISTS (SELECT 1 FROM public.parking_location_vehicle_types v WHERE v.location_id = l.id)
                          OR EXISTS (SELECT 1 FROM public.parking_location_vehicle_types v WHERE v.location_id = l.id AND v.vehicle_type = p_vehicle_type))
                    ORDER BY distance_m
                    LIMIT p_limit
                $$;
                """);

            migrationBuilder.DropIndex(
                name: "ix_payments_customer_id_paid_at",
                table: "payments");

            migrationBuilder.DropIndex(
                name: "ix_audit_logs_created_at",
                table: "audit_logs");

            migrationBuilder.CreateIndex(
                name: "ix_payments_customer_id",
                table: "payments",
                column: "customer_id");
        }
    }
}
