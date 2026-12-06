import 'leaflet/dist/leaflet.css'
import { divIcon, latLngBounds, type PointExpression } from 'leaflet'
import { useEffect, useMemo } from 'react'
import { MapContainer, Marker, TileLayer, useMap } from 'react-leaflet'
import { useFormat } from '@/features/booking/format'
import { ARCGIS_API_KEY } from '@/lib/env'
import { CITY_CENTER, pinStatus, type SearchHit } from './api'

const TILES = 'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas'
const LABELLED_TILES =
  'https://static-map-tiles-api.arcgis.com/arcgis/rest/services/static-basemap-tiles-service/v1/arcgis/light-gray/static/tile/{z}/{y}/{x}'
type Props = {
  hits: SearchHit[]
  selectedId?: string
  onSelect?: (hit: SearchHit) => void
  interactive?: boolean
  fitPadding?: { top: number; bottom: number; side: number }
  className?: string
  label: string
}

export function MapTiles() {
  if (!ARCGIS_API_KEY) {
    return (
      <TileLayer
        url={`${TILES}/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}`}
        attribution="© Esri, OpenStreetMap"
        maxZoom={16}
      />
    )
  }
  return (
    <TileLayer
      url={`${LABELLED_TILES}?language=en&token=${ARCGIS_API_KEY}`}
      attribution="Powered by Esri | Esri, TomTom, Garmin, FAO, NOAA, USGS, © OpenStreetMap contributors, and the GIS User Community"
      tileSize={512}
      zoomOffset={-1}
      maxZoom={19}
    />
  )
}

function FitToHits({ hits, padding }: { hits: SearchHit[]; padding: Props['fitPadding'] }) {
  const map = useMap()
  useEffect(() => {
    if (hits.length === 0) return
    const bounds = latLngBounds(hits.map((hit) => [hit.latitude ?? 0, hit.longitude ?? 0]))
    const pad = padding ?? { top: 48, bottom: 48, side: 48 }
    const topLeft: PointExpression = [pad.side, pad.top]
    const bottomRight: PointExpression = [pad.side, pad.bottom]
    map.fitBounds(bounds, {
      paddingTopLeft: topLeft,
      paddingBottomRight: bottomRight,
      maxZoom: 16,
      animate: false,
    })
  }, [map, hits, padding])
  return null
}

export function LotMap({
  hits,
  selectedId,
  onSelect,
  interactive = true,
  fitPadding,
  className = '',
  label,
}: Props) {
  const format = useFormat()
  const icons = useMemo(
    () =>
      new Map(
        hits.map((hit) => {
          const price =
            hit.hourlyRate != null ? format.money(hit.hourlyRate, hit.currency ?? 'EUR') : '·'
          const selected = hit.locationId === selectedId
          return [
            hit.locationId,
            divIcon({
              className: 'lot-pin',
              iconSize: [0, 0],
              html: `<span class="marker ${pinStatus(hit)}${selected ? ' sel' : ''}">${price}</span>`,
            }),
          ]
        }),
      ),
    [hits, selectedId, format],
  )

  return (
    <div role="region" aria-label={label} className={`lot-map ${className}`}>
      <MapContainer
        center={CITY_CENTER}
        zoom={14}
        zoomControl={interactive}
        dragging={interactive}
        scrollWheelZoom={interactive}
        doubleClickZoom={interactive}
        touchZoom={interactive}
        keyboard={interactive}
        className="size-full"
      >
        <MapTiles />
        <FitToHits hits={hits} padding={fitPadding} />
        {hits.map((hit) => (
          <Marker
            key={hit.locationId}
            position={[hit.latitude ?? 0, hit.longitude ?? 0]}
            icon={icons.get(hit.locationId)}
            keyboard={false}
            zIndexOffset={hit.locationId === selectedId ? 1000 : 0}
            eventHandlers={onSelect ? { click: () => onSelect(hit) } : undefined}
          />
        ))}
      </MapContainer>
    </div>
  )
}
