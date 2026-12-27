import { useEffect, useState } from 'react'
import type { Point } from './api'

export function useMyLocation(): Point | undefined {
  const [location, setLocation] = useState<Point>()

  useEffect(() => {
    if (!('geolocation' in navigator)) return
    const { geolocation } = navigator
    const watch = geolocation.watchPosition(
      ({ coords }) => setLocation([coords.latitude, coords.longitude]),
      undefined,
      { enableHighAccuracy: true },
    )
    return () => geolocation.clearWatch(watch)
  }, [])

  return location
}
