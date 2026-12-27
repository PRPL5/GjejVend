using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace GjejVend.Infrastructure.Persistence.Migrations
{
    public partial class BookingRules : Migration
    {
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.Sql("""
                CREATE OR REPLACE FUNCTION public.create_booking(
                    p_customer_id uuid,
                    p_location_id uuid,
                    p_starts_at timestamptz,
                    p_ends_at timestamptz,
                    p_vehicle_plate text,
                    p_vehicle_type text,
                    p_space_id uuid DEFAULT NULL,
                    p_vehicle_id uuid DEFAULT NULL) RETURNS public.bookings
                LANGUAGE plpgsql SET search_path = '' AS $$
                DECLARE
                    v_location public.parking_locations;
                    v_quote record;
                    v_commission_rate numeric(5, 4);
                    v_ttl_minutes integer;
                    v_commission numeric(10, 2);
                    v_booking public.bookings;
                BEGIN
                    IF p_ends_at <= p_starts_at OR p_starts_at < now() - interval '5 minutes' THEN
                        RAISE EXCEPTION 'booking_invalid_period';
                    END IF;

                    PERFORM 1 FROM public.profiles WHERE id = p_customer_id AND status = 'active' FOR NO KEY UPDATE;

                    IF NOT FOUND THEN
                        RAISE EXCEPTION 'booking_customer_inactive';
                    END IF;

                    IF (SELECT count(*) FROM public.bookings WHERE customer_id = p_customer_id AND status = 'pending' AND expires_at > now()) >= 3 THEN
                        RAISE EXCEPTION 'booking_too_many_unpaid';
                    END IF;

                    SELECT * INTO v_location
                    FROM public.parking_locations
                    WHERE id = p_location_id AND deleted_at IS NULL AND listing_status = 'published'
                    FOR NO KEY UPDATE;

                    IF NOT FOUND THEN
                        RAISE EXCEPTION 'booking_location_unavailable';
                    END IF;

                    PERFORM public.expire_pending_bookings(p_location_id);

                    IF v_location.inventory_mode <> 'spaces' AND p_space_id IS NOT NULL THEN
                        RAISE EXCEPTION 'booking_space_mismatch';
                    END IF;

                    IF EXISTS (
                        SELECT 1 FROM public.bookings b
                        WHERE b.customer_id = p_customer_id
                          AND b.location_id = p_location_id
                          AND b.status IN ('pending', 'confirmed', 'active')
                          AND regexp_replace(b.vehicle_plate, '[ -]', '', 'g') = regexp_replace(upper(p_vehicle_plate), '[ -]', '', 'g')
                          AND tstzrange(b.starts_at, b.ends_at, '[)') && tstzrange(p_starts_at, p_ends_at, '[)')) THEN
                        RAISE EXCEPTION 'booking_duplicate_plate';
                    END IF;

                    IF p_vehicle_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.vehicles WHERE id = p_vehicle_id AND user_id = p_customer_id) THEN
                        RAISE EXCEPTION 'booking_vehicle_not_owned';
                    END IF;

                    IF EXISTS (SELECT 1 FROM public.parking_location_vehicle_types WHERE location_id = p_location_id)
                       AND NOT EXISTS (SELECT 1 FROM public.parking_location_vehicle_types WHERE location_id = p_location_id AND vehicle_type = p_vehicle_type) THEN
                        RAISE EXCEPTION 'booking_vehicle_type_not_allowed';
                    END IF;

                    IF NOT public.location_is_open(p_location_id, p_starts_at, p_ends_at) THEN
                        RAISE EXCEPTION 'booking_outside_opening_hours';
                    END IF;

                    IF p_space_id IS NOT NULL THEN
                        IF NOT EXISTS (SELECT 1 FROM public.parking_spaces WHERE id = p_space_id AND location_id = p_location_id AND status = 'active' AND deleted_at IS NULL)
                           OR NOT public.space_is_free(p_space_id, p_starts_at, p_ends_at) THEN
                            RAISE EXCEPTION 'booking_space_unavailable';
                        END IF;
                    ELSIF public.location_free_capacity(p_location_id, p_starts_at, p_ends_at) < 1 THEN
                        RAISE EXCEPTION 'booking_no_capacity';
                    ELSIF v_location.inventory_mode = 'spaces' THEN
                        SELECT s.id INTO p_space_id
                        FROM public.parking_spaces s
                        WHERE s.location_id = p_location_id
                          AND s.status = 'active'
                          AND s.deleted_at IS NULL
                          AND (s.vehicle_type <> 'motorcycle' OR p_vehicle_type = 'motorcycle')
                          AND public.space_is_free(s.id, p_starts_at, p_ends_at)
                        ORDER BY s.vehicle_type = p_vehicle_type DESC, s.label
                        LIMIT 1;

                        IF NOT FOUND THEN
                            RAISE EXCEPTION 'booking_no_matching_space';
                        END IF;
                    END IF;

                    SELECT * INTO v_quote FROM public.quote_booking(p_location_id, p_space_id, p_starts_at, p_ends_at);
                    SELECT (value #>> '{}')::numeric INTO v_commission_rate FROM public.platform_settings WHERE key = 'commission_rate';
                    SELECT (value #>> '{}')::integer INTO v_ttl_minutes FROM public.platform_settings WHERE key = 'pending_booking_ttl_minutes';
                    v_commission := round(v_quote.total_amount * v_commission_rate, 2);

                    INSERT INTO public.bookings (
                        customer_id, location_id, space_id, vehicle_id, vehicle_plate, vehicle_type, starts_at, ends_at,
                        status, expires_at, total_amount, currency, commission_rate, commission_amount, provider_amount, pricing_snapshot)
                    VALUES (
                        p_customer_id, p_location_id, p_space_id, p_vehicle_id, upper(p_vehicle_plate), p_vehicle_type, p_starts_at, p_ends_at,
                        'pending', now() + make_interval(mins => v_ttl_minutes), v_quote.total_amount, v_quote.currency, v_commission_rate,
                        v_commission, v_quote.total_amount - v_commission,
                        jsonb_build_object('rate_id', v_quote.rate_id, 'minutes', v_quote.minutes, 'commission_rate', v_commission_rate))
                    RETURNING * INTO v_booking;

                    RETURN v_booking;
                END $$;

                CREATE TRIGGER audit_row_change
                    AFTER UPDATE OF status ON public.profiles
                    FOR EACH ROW WHEN (OLD.status IS DISTINCT FROM NEW.status AND NEW.status <> 'deleted')
                    EXECUTE FUNCTION public.audit_row_change();
                """);
        }

        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.Sql("""
                DROP TRIGGER IF EXISTS audit_row_change ON public.profiles;

                CREATE OR REPLACE FUNCTION public.create_booking(
                    p_customer_id uuid,
                    p_location_id uuid,
                    p_starts_at timestamptz,
                    p_ends_at timestamptz,
                    p_vehicle_plate text,
                    p_vehicle_type text,
                    p_space_id uuid DEFAULT NULL,
                    p_vehicle_id uuid DEFAULT NULL) RETURNS public.bookings
                LANGUAGE plpgsql SET search_path = '' AS $$
                DECLARE
                    v_location public.parking_locations;
                    v_quote record;
                    v_commission_rate numeric(5, 4);
                    v_ttl_minutes integer;
                    v_commission numeric(10, 2);
                    v_booking public.bookings;
                BEGIN
                    IF p_ends_at <= p_starts_at OR p_starts_at < now() - interval '5 minutes' THEN
                        RAISE EXCEPTION 'booking_invalid_period';
                    END IF;

                    IF NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = p_customer_id AND status = 'active') THEN
                        RAISE EXCEPTION 'booking_customer_inactive';
                    END IF;

                    SELECT * INTO v_location
                    FROM public.parking_locations
                    WHERE id = p_location_id AND deleted_at IS NULL AND listing_status = 'published'
                    FOR NO KEY UPDATE;

                    IF NOT FOUND THEN
                        RAISE EXCEPTION 'booking_location_unavailable';
                    END IF;

                    PERFORM public.expire_pending_bookings(p_location_id);

                    IF (v_location.inventory_mode = 'spaces') <> (p_space_id IS NOT NULL) THEN
                        RAISE EXCEPTION 'booking_space_mismatch';
                    END IF;

                    IF p_vehicle_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.vehicles WHERE id = p_vehicle_id AND user_id = p_customer_id) THEN
                        RAISE EXCEPTION 'booking_vehicle_not_owned';
                    END IF;

                    IF EXISTS (SELECT 1 FROM public.parking_location_vehicle_types WHERE location_id = p_location_id)
                       AND NOT EXISTS (SELECT 1 FROM public.parking_location_vehicle_types WHERE location_id = p_location_id AND vehicle_type = p_vehicle_type) THEN
                        RAISE EXCEPTION 'booking_vehicle_type_not_allowed';
                    END IF;

                    IF NOT public.location_is_open(p_location_id, p_starts_at, p_ends_at) THEN
                        RAISE EXCEPTION 'booking_outside_opening_hours';
                    END IF;

                    IF p_space_id IS NOT NULL THEN
                        IF NOT EXISTS (SELECT 1 FROM public.parking_spaces WHERE id = p_space_id AND location_id = p_location_id AND status = 'active' AND deleted_at IS NULL)
                           OR NOT public.space_is_free(p_space_id, p_starts_at, p_ends_at) THEN
                            RAISE EXCEPTION 'booking_space_unavailable';
                        END IF;
                    ELSIF public.location_free_capacity(p_location_id, p_starts_at, p_ends_at) < 1 THEN
                        RAISE EXCEPTION 'booking_no_capacity';
                    END IF;

                    SELECT * INTO v_quote FROM public.quote_booking(p_location_id, p_space_id, p_starts_at, p_ends_at);
                    SELECT (value #>> '{}')::numeric INTO v_commission_rate FROM public.platform_settings WHERE key = 'commission_rate';
                    SELECT (value #>> '{}')::integer INTO v_ttl_minutes FROM public.platform_settings WHERE key = 'pending_booking_ttl_minutes';
                    v_commission := round(v_quote.total_amount * v_commission_rate, 2);

                    INSERT INTO public.bookings (
                        customer_id, location_id, space_id, vehicle_id, vehicle_plate, vehicle_type, starts_at, ends_at,
                        status, expires_at, total_amount, currency, commission_rate, commission_amount, provider_amount, pricing_snapshot)
                    VALUES (
                        p_customer_id, p_location_id, p_space_id, p_vehicle_id, upper(p_vehicle_plate), p_vehicle_type, p_starts_at, p_ends_at,
                        'pending', now() + make_interval(mins => v_ttl_minutes), v_quote.total_amount, v_quote.currency, v_commission_rate,
                        v_commission, v_quote.total_amount - v_commission,
                        jsonb_build_object('rate_id', v_quote.rate_id, 'minutes', v_quote.minutes, 'commission_rate', v_commission_rate))
                    RETURNING * INTO v_booking;

                    RETURN v_booking;
                END $$;
                """);
        }
    }
}
