import 'leaflet/dist/leaflet.css'
import { divIcon, latLngBounds, type PointExpression } from 'leaflet'
import { useEffect, useMemo, useRef, type RefObject } from 'react'
import { MapContainer, Marker, TileLayer, useMap, useMapEvents } from 'react-leaflet'
import { useTranslation } from 'react-i18next'
import { useFormat } from '@/features/booking/format'
import { ARCGIS_API_KEY } from '@/lib/env'
import { CITY_CENTER, pinStatus, type Bounds, type Point, type SearchHit } from './api'

const TILES = 'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas'
const LABELLED_TILES =
  'https://static-map-tiles-api.arcgis.com/arcgis/rest/services/static-basemap-tiles-service/v1/arcgis/light-gray/static/tile/{z}/{y}/{x}'
type Props = {
  hits: SearchHit[]
  selectedId?: string
  onSelect?: (hit: SearchHit) => void
  onMove?: (bounds: Bounds) => void
  onPoint?: (hit?: SearchHit) => void
  me?: Point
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

function FitToHits({
  hits,
  padding,
  once,
  fittingRef,
}: {
  hits: SearchHit[]
  padding: Props['fitPadding']
  once: boolean
  fittingRef: RefObject<boolean>
}) {
  const map = useMap()
  const done = useRef(false)
  useEffect(() => {
    if (hits.length === 0 || (once && done.current)) return
    done.current = true
    const bounds = latLngBounds(hits.map((hit) => [hit.latitude ?? 0, hit.longitude ?? 0]))
    const pad = padding ?? { top: 48, bottom: 48, side: 48 }
    const topLeft: PointExpression = [pad.side, pad.top]
    const bottomRight: PointExpression = [pad.side, pad.bottom]
    fittingRef.current = true
    map.fitBounds(bounds, {
      paddingTopLeft: topLeft,
      paddingBottomRight: bottomRight,
      maxZoom: 16,
      animate: false,
    })
    fittingRef.current = false
  }, [map, hits, padding, once, fittingRef])
  return null
}

function ReportMoves({
  onMove,
  fittingRef,
}: {
  onMove: (bounds: Bounds) => void
  fittingRef: RefObject<boolean>
}) {
  useMapEvents({
    moveend: (event) => {
      if (fittingRef.current) return
      const box = event.target.getBounds()
      const round = (value: number) => Math.round(value * 10_000) / 10_000
      onMove({
        minLat: round(box.getSouth()),
        minLng: round(box.getWest()),
        maxLat: round(box.getNorth()),
        maxLng: round(box.getEast()),
      })
    },
  })
  return null
}

function MyLocation({ position }: { position: Point }) {
  const { t } = useTranslation()
  const label = t('mapPage.you')
  const icon = useMemo(
    () =>
      divIcon({
        className: '',
        iconSize: [20, 20],
        html: `<span class="my-location" role="img" aria-label="${label}"></span>`,
      }),
    [label],
  )
  return (
    <Marker
      position={position}
      icon={icon}
      interactive={false}
      keyboard={false}
      zIndexOffset={2000}
    />
  )
}

export function LotMap({
  hits,
  selectedId,
  onSelect,
  onMove,
  onPoint,
  me,
  interactive = true,
  fitPadding,
  className = '',
  label,
}: Props) {
  const format = useFormat()
  const fittingRef = useRef(false)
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
    <div role="region" aria-label={label} className={`lot-map isolate ${className}`}>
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
        <FitToHits hits={hits} padding={fitPadding} once={onMove != null} fittingRef={fittingRef} />
        {onMove ? <ReportMoves onMove={onMove} fittingRef={fittingRef} /> : null}
        {hits.map((hit) => (
          <Marker
            key={hit.locationId}
            position={[hit.latitude ?? 0, hit.longitude ?? 0]}
            icon={icons.get(hit.locationId)}
            keyboard={false}
            zIndexOffset={hit.locationId === selectedId ? 1000 : 0}
            eventHandlers={{
              click: () => onSelect?.(hit),
              mouseover: () => onPoint?.(hit),
              mouseout: () => onPoint?.(),
              mousedown: () => onPoint?.(),
            }}
          />
        ))}
        {me ? <MyLocation position={me} /> : null}
      </MapContainer>
    </div>
  )
}
