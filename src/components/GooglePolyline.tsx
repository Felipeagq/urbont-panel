'use client';

import { useEffect, useRef } from 'react';
import { useMap } from '@vis.gl/react-google-maps';

interface GooglePolylineProps {
  path: { lat: number; lng: number }[];
  strokeColor: string;
  strokeOpacity?: number;
  strokeWeight?: number;
}

/**
 * Una línea sobre el mapa. `@vis.gl/react-google-maps` no trae `Polyline` en el
 * paquete núcleo: mismo wrapper imperativo que `GoogleCircle`.
 *
 * La línea se crea una vez y en cada cambio solo se le cambia el camino: el
 * recorrido se relee cada pocos segundos y recrearla haría parpadear el mapa.
 */
export function GooglePolyline({ path, strokeColor, strokeOpacity = 0.9, strokeWeight = 4 }: GooglePolylineProps) {
  const map = useMap();
  const lineRef = useRef<google.maps.Polyline | null>(null);

  useEffect(() => {
    if (!map) return;
    const line = new google.maps.Polyline({ map, strokeColor, strokeOpacity, strokeWeight, clickable: false });
    lineRef.current = line;
    return () => {
      line.setMap(null);
      lineRef.current = null;
    };
  }, [map, strokeColor, strokeOpacity, strokeWeight]);

  useEffect(() => {
    lineRef.current?.setPath(path);
  }, [path, map, strokeColor, strokeOpacity, strokeWeight]);

  return null;
}
