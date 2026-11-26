import React, { useEffect, useRef, useState } from 'react';
import * as maplibregl from 'maplibre-gl';
import maplibreWorkerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';
import { load as load2GisMapGL } from '@2gis/mapgl';
import L from 'leaflet';
import { Compass, Layers, RotateCcw } from 'lucide-react';
import type { IssueCategory, IssueRecord } from '../types/qalafix.ts';
import { CATEGORY_STYLE } from '../utils/issueStyles.ts';

maplibregl.setWorkerUrl(maplibreWorkerUrl);

interface CityMapProps {
  issues?: IssueRecord[];
  center?: [number, number]; // [lat, lng]
  zoom?: number;
  focusTarget?: { lat: number; lng: number; zoom?: number; seq?: number } | null;
  onSelectIssue?: (issue: IssueRecord) => void;
  mode?: 'hero' | 'explore' | 'picker';
  pickerCoords?: { lat: number; lng: number } | null;
  onPickLocation?: (lat: number, lng: number) => void;
  areaSelectionActive?: boolean;
  areaCenter?: { lat: number; lng: number } | null;
  onSelectAreaCenter?: (lat: number, lng: number) => void;
  showHeatmap?: boolean;
  className?: string;
}

// Default panoramic view covering all 8 districts of Almaty
const ALMATY_CENTER_LNG_LAT: [number, number] = [76.905, 43.254];
const ALMATY_DEFAULT_ZOOM = 11.7;

function getCategorySvgPath(cat: IssueCategory): string {
  switch (cat) {
    case 'roads':
      return '<path d="M4 19L8 5M16 5l4 14M12 7v2M12 13v2" stroke="white" stroke-width="2" stroke-linecap="round"/>';
    case 'lighting':
      return '<path d="M9 18h6M10 21h4M12 3a5 5 0 0 0-3 9v2h6v-2a5 5 0 0 0-3-9z" stroke="white" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" fill="none"/>';
    case 'sidewalks':
      return '<path d="M4 16h16M7 12h10M9 8h6" stroke="white" stroke-width="2" stroke-linecap="round"/>';
    case 'cleanliness':
      return '<path d="M5 7h14M9 7V5h6v2M7 7l1 12h8l1-12" stroke="white" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" fill="none"/>';
    case 'safety':
      return '<path d="M12 4L3 19h18L12 4zM12 10v4M12 17h.01" stroke="white" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" fill="none"/>';
    case 'public_spaces':
      return '<path d="M12 3v18M8 10l4-4 4 4M7 15l5-4 5 4" stroke="white" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" fill="none"/>';
    default:
      return '<circle cx="12" cy="12" r="4" fill="white"/>';
  }
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function buildPinElement(
  issue: IssueRecord,
  onClick: (issue: IssueRecord) => void
): HTMLDivElement {
  const style = CATEGORY_STYLE[issue.category] || CATEGORY_STYLE.other;
  const fill = issue.status === 'resolved' ? '#16A34A' : style.color;

  const wrapper = document.createElement('div');
  wrapper.className = 'qalafix-3d-pin';
  wrapper.style.position = 'relative';
  wrapper.style.width = '30px';
  wrapper.style.height = '36px';
  wrapper.style.display = 'flex';
  wrapper.style.alignItems = 'flex-start';
  wrapper.style.justifyContent = 'center';

  wrapper.innerHTML = `
    <div class="qalafix-pin-tooltip">${escapeHtml(issue.title)} · ${escapeHtml(issue.district)}</div>
    <div style="width:28px;height:28px;border-radius:9999px;background:${fill};border:2.5px solid #ffffff;box-shadow:0 6px 14px rgba(15,23,42,0.28);display:flex;align-items:center;justify-content:center;">
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none">${getCategorySvgPath(issue.category)}</svg>
    </div>
    <div style="position:absolute;bottom:2px;left:50%;transform:translateX(-50%);width:0;height:0;border-left:5px solid transparent;border-right:5px solid transparent;border-top:7px solid ${fill};"></div>
  `;

  wrapper.addEventListener('click', (e) => {
    e.stopPropagation();
    onClick(issue);
  });

  return wrapper;
}

function createCircleGeoJSON(
  centerLng: number,
  centerLat: number,
  radiusMeters: number
): GeoJSON.Feature<GeoJSON.Polygon> {
  const points = 48;
  const coords: [number, number][] = [];
  const distanceX = radiusMeters / (111320 * Math.cos((centerLat * Math.PI) / 180));
  const distanceY = radiusMeters / 110540;
  for (let i = 0; i <= points; i++) {
    const theta = (i / points) * (2 * Math.PI);
    coords.push([
      centerLng + distanceX * Math.cos(theta),
      centerLat + distanceY * Math.sin(theta),
    ]);
  }
  return {
    type: 'Feature',
    properties: {},
    geometry: {
      type: 'Polygon',
      coordinates: [coords],
    },
  };
}

export const CityMap: React.FC<CityMapProps> = ({
  issues = [],
  center,
  zoom,
  focusTarget = null,
  onSelectIssue,
  mode = 'explore',
  pickerCoords = null,
  onPickLocation,
  areaSelectionActive = false,
  areaCenter = null,
  onSelectAreaCenter,
  showHeatmap = false,
  className = '',
}) => {
  const dgisKey = (import.meta.env.VITE_DGIS_API_KEY as string | undefined)?.trim();

  const containerRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<'dgis' | 'maplibre' | 'leaflet'>('maplibre');
  const dgisMapRef = useRef<any>(null);
  const dgisMarkersRef = useRef<any[]>([]);
  const mlMapRef = useRef<maplibregl.Map | null>(null);
  const mlMarkersRef = useRef<maplibregl.Marker[]>([]);
  const mlPickerRef = useRef<maplibregl.Marker | null>(null);
  const mlLoadedRef = useRef<boolean>(false);

  const leafletMapRef = useRef<L.Map | null>(null);
  const leafletLayerRef = useRef<L.LayerGroup | null>(null);

  const [is3D, setIs3D] = useState(true);
  const [activeEngineLabel, setActiveEngineLabel] = useState<string>(
    dgisKey ? '2GIS 3D' : '3D Алматы'
  );

  const onSelectIssueRef = useRef(onSelectIssue);
  onSelectIssueRef.current = onSelectIssue;
  const onPickLocationRef = useRef(onPickLocation);
  onPickLocationRef.current = onPickLocation;
  const onSelectAreaCenterRef = useRef(onSelectAreaCenter);
  onSelectAreaCenterRef.current = onSelectAreaCenter;
  const areaSelectionActiveRef = useRef(areaSelectionActive);
  areaSelectionActiveRef.current = areaSelectionActive;
  const modeRef = useRef(mode);
  modeRef.current = mode;
  const latestIssuesRef = useRef(issues);
  latestIssuesRef.current = issues;
  const latestHeatmapRef = useRef(showHeatmap);
  latestHeatmapRef.current = showHeatmap;
  const latestAreaRef = useRef(areaCenter);
  latestAreaRef.current = areaCenter;

  const initialLngLat: [number, number] = center
    ? [center[1], center[0]]
    : ALMATY_CENTER_LNG_LAT;
  const initialZoom = zoom ?? (mode === 'picker' ? 14 : ALMATY_DEFAULT_ZOOM);

  // Sync Heatmap + Area Overlay on MapLibre
  const syncMapLibreOverlays = (
    map: maplibregl.Map,
    currentIssues: IssueRecord[],
    heatmapOn: boolean,
    area: { lat: number; lng: number } | null
  ) => {
    if (!mlLoadedRef.current) return;

    const heatSource = map.getSource('qalafix-heat') as maplibregl.GeoJSONSource | undefined;
    const heatData: GeoJSON.FeatureCollection = {
      type: 'FeatureCollection',
      features: heatmapOn
        ? currentIssues.map((i) => ({
            type: 'Feature',
            properties: {
              weight: i.priority === 'critical' || i.priority === 'high' ? 1 : 0.6,
            },
            geometry: {
              type: 'Point',
              coordinates: [i.longitude, i.latitude],
            },
          }))
        : [],
    };
    if (heatSource) {
      heatSource.setData(heatData);
    }

    const areaSource = map.getSource('qalafix-area') as maplibregl.GeoJSONSource | undefined;
    const areaData: GeoJSON.FeatureCollection = {
      type: 'FeatureCollection',
      features: area ? [createCircleGeoJSON(area.lng, area.lat, 600)] : [],
    };
    if (areaSource) {
      areaSource.setData(areaData);
    }
  };

  // Initialize 3D Map (2GIS 3D MapGL if key exists -> MapLibre GL 3D -> Leaflet fallback if no WebGL)
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    let cancelled = false;
    let resizeObs: ResizeObserver | null = null;

    const initLeafletFallback = () => {
      if (cancelled || leafletMapRef.current) return;
      engineRef.current = 'leaflet';
      setActiveEngineLabel('2D Fallback');

      const lMap = L.map(el, {
        center: [initialLngLat[1], initialLngLat[0]],
        zoom: Math.round(initialZoom),
        scrollWheelZoom: mode !== 'hero',
      });
      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '&copy; OpenStreetMap',
      }).addTo(lMap);

      const group = L.layerGroup().addTo(lMap);
      lMap.on('click', (e: L.LeafletMouseEvent) => {
        if (modeRef.current === 'picker' && onPickLocationRef.current) {
          onPickLocationRef.current(
            Number(e.latlng.lat.toFixed(6)),
            Number(e.latlng.lng.toFixed(6))
          );
        } else if (areaSelectionActiveRef.current && onSelectAreaCenterRef.current) {
          onSelectAreaCenterRef.current(
            Number(e.latlng.lat.toFixed(6)),
            Number(e.latlng.lng.toFixed(6))
          );
        }
      });

      leafletMapRef.current = lMap;
      leafletLayerRef.current = group;
      resizeObs = new ResizeObserver(() => lMap.invalidateSize());
      resizeObs.observe(el);
    };

    const initMapLibre3D = () => {
      if (cancelled) return;
      try {
        const mlMap = new maplibregl.Map({
          container: el,
          style: 'https://tiles.openfreemap.org/styles/liberty',
          center: initialLngLat,
          zoom: initialZoom,
          pitch: is3D ? 48 : 0,
          bearing: is3D ? -14 : 0,
          scrollZoom: mode !== 'hero',
        });

        engineRef.current = 'maplibre';
        setActiveEngineLabel('3D Алматы');
        mlMap.addControl(
          new maplibregl.NavigationControl({ visualizePitch: true }),
          'bottom-right'
        );

        mlMap.on('load', () => {
          if (cancelled) return;
          mlLoadedRef.current = true;

          // Realistic sunlight & subtle sky horizon for 3D depth
          try {
            mlMap.setLight({
              anchor: 'viewport',
              color: '#fff9ef',
              intensity: 0.45,
              position: [1.4, 200, 42],
            });
          } catch {
            // ignore if style light unsupported
          }

          // Upgrade 3D buildings with realistic multi-colored architectural facades & zoom range
          // Upgrade highways, primary avenues, streets, parks, and rivers like a real navigation/GIS map
          const styleLayers = mlMap.getStyle()?.layers || [];
          styleLayers.forEach((layer: { type?: string; id: string }) => {
            const id = layer.id;

            if (layer.type === 'fill-extrusion') {
              mlMap.setLayerZoomRange(id, 10.5, 24);
              try {
                mlMap.setPaintProperty(id, 'fill-extrusion-opacity', 0.94);
                mlMap.setPaintProperty(id, 'fill-extrusion-vertical-gradient', true);
                mlMap.setPaintProperty(id, 'fill-extrusion-color', [
                  'coalesce',
                  ['get', 'colour'],
                  [
                    'case',
                    ['>=', ['coalesce', ['get', 'render_height'], 10], 45],
                    [
                      'match',
                      ['%', ['abs', ['round', ['+', ['coalesce', ['id'], 3], ['coalesce', ['get', 'render_height'], 45]]]], 4],
                      0, '#6B8EAD',
                      1, '#7D9FB8',
                      2, '#5F7F99',
                      '#8CA9C0',
                    ],
                    ['>=', ['coalesce', ['get', 'render_height'], 10], 22],
                    [
                      'match',
                      ['%', ['abs', ['round', ['+', ['coalesce', ['id'], 1], ['*', ['coalesce', ['get', 'render_height'], 24], 2]]]], 6],
                      0, '#D4B89B',
                      1, '#B8C5D0',
                      2, '#C8A58C',
                      3, '#CBD2C9',
                      4, '#9FB4C4',
                      '#DECAB4',
                    ],
                    [
                      'match',
                      ['%', ['abs', ['round', ['+', ['coalesce', ['id'], 2], ['*', ['coalesce', ['get', 'render_height'], 9], 3]]]], 7],
                      0, '#E8DCCB',
                      1, '#DC9F84',
                      2, '#E2C9A6',
                      3, '#C9D3CB',
                      4, '#D3B8A6',
                      5, '#BCC6CF',
                      '#EADCC9',
                    ],
                  ],
                ]);
              } catch {
                // fallback silently
              }
            }

            // Motorways & Expressways (Аль-Фараби, ВОАД, Саина, Рыскулова)
            if (id === 'road_motorway' || id === 'bridge_motorway' || id === 'road_motorway_link' || id === 'bridge_motorway_link') {
              try {
                mlMap.setPaintProperty(id, 'line-color', '#F59E0B');
                mlMap.setPaintProperty(id, 'line-width', [
                  'interpolate', ['exponential', 1.4], ['zoom'],
                  10, 2.2,
                  13, 4.5,
                  16, 10,
                  18, 18,
                ]);
              } catch {}
            } else if (id === 'road_motorway_casing' || id === 'bridge_motorway_casing' || id === 'bridge_motorway_link_casing') {
              try {
                mlMap.setPaintProperty(id, 'line-color', '#92400E');
                mlMap.setPaintProperty(id, 'line-width', [
                  'interpolate', ['exponential', 1.4], ['zoom'],
                  10, 3.6,
                  13, 6.8,
                  16, 13,
                  18, 22,
                ]);
              } catch {}
            } else if (id === 'road_trunk_primary' || id === 'bridge_trunk_primary') {
              // Major Avenues (Абая, Толе би, Сатпаева, Достык, Назарбаева, Райымбека)
              try {
                mlMap.setPaintProperty(id, 'line-color', '#FCD34D');
                mlMap.setPaintProperty(id, 'line-width', [
                  'interpolate', ['exponential', 1.4], ['zoom'],
                  10, 1.6,
                  13, 3.6,
                  16, 8.5,
                  18, 15,
                ]);
              } catch {}
            } else if (id === 'road_trunk_primary_casing' || id === 'bridge_trunk_primary_casing') {
              try {
                mlMap.setPaintProperty(id, 'line-color', '#B45309');
                mlMap.setPaintProperty(id, 'line-width', [
                  'interpolate', ['exponential', 1.4], ['zoom'],
                  10, 2.6,
                  13, 5.2,
                  16, 11,
                  18, 18.5,
                ]);
              } catch {}
            } else if (id === 'road_secondary_tertiary' || id === 'bridge_secondary_tertiary') {
              try {
                mlMap.setPaintProperty(id, 'line-color', '#FFFFFF');
              } catch {}
            } else if (id === 'road_secondary_tertiary_casing' || id === 'bridge_secondary_tertiary_casing') {
              try {
                mlMap.setPaintProperty(id, 'line-color', '#94A3B8');
              } catch {}
            } else if (id === 'road_minor' || id === 'bridge_street') {
              try {
                mlMap.setPaintProperty(id, 'line-color', '#F8FAFC');
              } catch {}
            } else if (id === 'road_minor_casing' || id === 'bridge_street_casing') {
              try {
                mlMap.setPaintProperty(id, 'line-color', '#CBD5E1');
              } catch {}
            } else if (id === 'park' || id === 'landcover_wood' || id === 'landuse_park') {
              try {
                mlMap.setPaintProperty(id, 'fill-color', '#CBE6C1');
              } catch {}
            } else if (id === 'water' || id === 'waterway') {
              try {
                if (layer.type === 'fill') mlMap.setPaintProperty(id, 'fill-color', '#7CC4F2');
                if (layer.type === 'line') mlMap.setPaintProperty(id, 'line-color', '#7CC4F2');
              } catch {}
            }
          });

          mlMap.addSource('qalafix-heat', {
            type: 'geojson',
            data: { type: 'FeatureCollection', features: [] },
          });
          mlMap.addLayer({
            id: 'qalafix-heat-layer',
            type: 'heatmap',
            source: 'qalafix-heat',
            paint: {
              'heatmap-weight': ['get', 'weight'],
              'heatmap-intensity': 1.2,
              'heatmap-radius': 34,
              'heatmap-opacity': 0.72,
              'heatmap-color': [
                'interpolate',
                ['linear'],
                ['heatmap-density'],
                0,
                'rgba(13,148,136,0)',
                0.3,
                'rgba(245,158,11,0.45)',
                0.7,
                'rgba(234,88,12,0.7)',
                1,
                'rgba(220,38,38,0.88)',
              ],
            },
          });

          mlMap.addSource('qalafix-area', {
            type: 'geojson',
            data: { type: 'FeatureCollection', features: [] },
          });
          mlMap.addLayer({
            id: 'qalafix-area-fill',
            type: 'fill',
            source: 'qalafix-area',
            paint: {
              'fill-color': '#0D9488',
              'fill-opacity': 0.14,
            },
          });
          mlMap.addLayer({
            id: 'qalafix-area-line',
            type: 'line',
            source: 'qalafix-area',
            paint: {
              'line-color': '#0D9488',
              'line-width': 2,
              'line-dasharray': [3, 2],
            },
          });

          syncMapLibreOverlays(
            mlMap,
            latestIssuesRef.current,
            latestHeatmapRef.current,
            latestAreaRef.current
          );
        });

        mlMap.on('click', (e: maplibregl.MapMouseEvent) => {
          if (modeRef.current === 'picker' && onPickLocationRef.current) {
            onPickLocationRef.current(
              Number(e.lngLat.lat.toFixed(6)),
              Number(e.lngLat.lng.toFixed(6))
            );
          } else if (areaSelectionActiveRef.current && onSelectAreaCenterRef.current) {
            onSelectAreaCenterRef.current(
              Number(e.lngLat.lat.toFixed(6)),
              Number(e.lngLat.lng.toFixed(6))
            );
          }
        });

        mlMap.on('error', (evt: maplibregl.ErrorEvent) => {
          if (String(evt?.error?.message || '').toLowerCase().includes('webgl')) {
            mlMap.remove();
            mlMapRef.current = null;
            initLeafletFallback();
          }
        });

        mlMapRef.current = mlMap;
        resizeObs = new ResizeObserver(() => mlMap.resize());
        resizeObs.observe(el);
      } catch {
        initLeafletFallback();
      }
    };

    const init2Gis3D = async () => {
      try {
        const mapglAPI = await load2GisMapGL();
        if (cancelled) return;
        const map = new mapglAPI.Map(el, {
          center: initialLngLat,
          zoom: initialZoom,
          pitch: is3D ? 48 : 0,
          rotation: is3D ? -14 : 0,
          key: dgisKey!,
        });

        engineRef.current = 'dgis';
        setActiveEngineLabel('2GIS 3D MapGL');

        map.on('click', (e: any) => {
          const [lng, lat] = e.lngLat;
          if (modeRef.current === 'picker' && onPickLocationRef.current) {
            onPickLocationRef.current(Number(lat.toFixed(6)), Number(lng.toFixed(6)));
          } else if (areaSelectionActiveRef.current && onSelectAreaCenterRef.current) {
            onSelectAreaCenterRef.current(Number(lat.toFixed(6)), Number(lng.toFixed(6)));
          }
        });

        dgisMapRef.current = { map, api: mapglAPI };
        resizeObs = new ResizeObserver(() => map.invalidateSize());
        resizeObs.observe(el);
      } catch {
        initMapLibre3D();
      }
    };

    if (dgisKey) {
      init2Gis3D();
    } else {
      initMapLibre3D();
    }

    return () => {
      cancelled = true;
      resizeObs?.disconnect();

      dgisMarkersRef.current.forEach((m) => m.destroy?.());
      dgisMarkersRef.current = [];
      if (dgisMapRef.current) {
        dgisMapRef.current.map.destroy?.();
        dgisMapRef.current = null;
      }

      mlMarkersRef.current.forEach((m) => m.remove());
      mlMarkersRef.current = [];
      mlPickerRef.current?.remove();
      mlPickerRef.current = null;
      if (mlMapRef.current) {
        mlMapRef.current.remove();
        mlMapRef.current = null;
        mlLoadedRef.current = false;
      }

      if (leafletMapRef.current) {
        leafletMapRef.current.remove();
        leafletMapRef.current = null;
      }
    };
  }, [dgisKey]);

  // Update 3D pitch toggle dynamically
  useEffect(() => {
    if (dgisMapRef.current) {
      dgisMapRef.current.map.setPitch(is3D ? 48 : 0);
      dgisMapRef.current.map.setRotation(is3D ? -14 : 0);
    }
    if (mlMapRef.current) {
      mlMapRef.current.easeTo({
        pitch: is3D ? 48 : 0,
        bearing: is3D ? -14 : 0,
        duration: 450,
      });
    }
  }, [is3D]);

  // Fly to focusTarget smoothly
  useEffect(() => {
    if (!focusTarget) return;
    if (dgisMapRef.current) {
      dgisMapRef.current.map.setCenter([focusTarget.lng, focusTarget.lat], {
        animate: true,
      });
      if (focusTarget.zoom) {
        dgisMapRef.current.map.setZoom(focusTarget.zoom, { animate: true });
      }
    }
    if (mlMapRef.current) {
      mlMapRef.current.flyTo({
        center: [focusTarget.lng, focusTarget.lat],
        zoom: focusTarget.zoom ?? 14.8,
        pitch: is3D ? 52 : 0,
        duration: 850,
      });
    }
    if (leafletMapRef.current) {
      leafletMapRef.current.flyTo(
        [focusTarget.lat, focusTarget.lng],
        focusTarget.zoom ?? 15,
        { duration: 0.7 }
      );
    }
  }, [focusTarget]);

  // Render ALL markers simultaneously without clustering!
  useEffect(() => {
    if (mode === 'picker') return;

    // 2GIS 3D MapGL markers
    if (dgisMapRef.current) {
      const { map, api } = dgisMapRef.current;
      dgisMarkersRef.current.forEach((m) => m.destroy?.());
      dgisMarkersRef.current = [];

      issues.forEach((issue) => {
        const pinEl = buildPinElement(issue, (item) => {
          onSelectIssueRef.current?.(item);
        });
        const marker = new api.HtmlMarker(map, {
          coordinates: [issue.longitude, issue.latitude],
          html: pinEl,
        });
        dgisMarkersRef.current.push(marker);
      });
    }

    // MapLibre 3D markers (zero clustering — all markers visible)
    if (mlMapRef.current) {
      const map = mlMapRef.current;
      mlMarkersRef.current.forEach((m) => m.remove());
      mlMarkersRef.current = [];

      issues.forEach((issue) => {
        const pinEl = buildPinElement(issue, (item) => {
          onSelectIssueRef.current?.(item);
        });
        const marker = new maplibregl.Marker({ element: pinEl, anchor: 'bottom' })
          .setLngLat([issue.longitude, issue.latitude])
          .addTo(map);
        mlMarkersRef.current.push(marker);
      });

      syncMapLibreOverlays(map, issues, showHeatmap, areaCenter);
    }

    // Leaflet fallback markers (zero clustering)
    if (leafletMapRef.current && leafletLayerRef.current) {
      const group = leafletLayerRef.current;
      group.clearLayers();
      issues.forEach((issue) => {
        const pinEl = buildPinElement(issue, (item) => {
          onSelectIssueRef.current?.(item);
        });
        const marker = L.marker([issue.latitude, issue.longitude], {
          icon: L.divIcon({
            html: pinEl.outerHTML,
            className: 'qalafix-pin-wrapper',
            iconSize: [30, 36],
            iconAnchor: [15, 34],
          }),
        });
        marker.on('click', () => onSelectIssueRef.current?.(issue));
        marker.addTo(group);
      });
    }
  }, [issues, mode, showHeatmap, areaCenter]);

  // Render Picker Marker
  useEffect(() => {
    if (mode !== 'picker' || !pickerCoords) return;

    if (mlMapRef.current) {
      mlPickerRef.current?.remove();
      const el = document.createElement('div');
      el.style.width = '26px';
      el.style.height = '26px';
      el.style.borderRadius = '9999px';
      el.style.background = '#0D9488';
      el.style.border = '3px solid #ffffff';
      el.style.boxShadow = '0 6px 16px rgba(13,148,136,0.45)';

      const marker = new maplibregl.Marker({ element: el, draggable: true })
        .setLngLat([pickerCoords.lng, pickerCoords.lat])
        .addTo(mlMapRef.current);

      marker.on('dragend', () => {
        const pos = marker.getLngLat();
        onPickLocationRef.current?.(
          Number(pos.lat.toFixed(6)),
          Number(pos.lng.toFixed(6))
        );
      });
      mlPickerRef.current = marker;
    }

    if (dgisMapRef.current) {
      const { map, api } = dgisMapRef.current;
      dgisMarkersRef.current.forEach((m) => m.destroy?.());
      dgisMarkersRef.current = [];
      const marker = new api.HtmlMarker(map, {
        coordinates: [pickerCoords.lng, pickerCoords.lat],
        html: `<div style="width:26px;height:26px;border-radius:9999px;background:#0D9488;border:3px solid #ffffff;box-shadow:0 6px 16px rgba(13,148,136,0.45);"></div>`,
      });
      dgisMarkersRef.current.push(marker);
    }

    if (leafletMapRef.current && leafletLayerRef.current) {
      const group = leafletLayerRef.current;
      group.clearLayers();
      L.circleMarker([pickerCoords.lat, pickerCoords.lng], {
        radius: 10,
        color: '#ffffff',
        weight: 3,
        fillColor: '#0D9488',
        fillOpacity: 1,
      }).addTo(group);
    }
  }, [pickerCoords, mode]);

  const handleResetAlmaty = () => {
    if (mlMapRef.current) {
      mlMapRef.current.flyTo({
        center: ALMATY_CENTER_LNG_LAT,
        zoom: ALMATY_DEFAULT_ZOOM,
        pitch: is3D ? 48 : 0,
        bearing: is3D ? -14 : 0,
        duration: 750,
      });
    }
    if (dgisMapRef.current) {
      dgisMapRef.current.map.setCenter(ALMATY_CENTER_LNG_LAT, { animate: true });
      dgisMapRef.current.map.setZoom(ALMATY_DEFAULT_ZOOM, { animate: true });
      dgisMapRef.current.map.setPitch(is3D ? 48 : 0);
    }
    if (leafletMapRef.current) {
      leafletMapRef.current.flyTo([ALMATY_CENTER_LNG_LAT[1], ALMATY_CENTER_LNG_LAT[0]], 12);
    }
  };

  return (
    <div
      className={`relative w-full h-full min-h-[200px] bg-slate-100 overflow-hidden ${className}`}
    >
      <div
        ref={containerRef}
        className={`w-full h-full ${
          mode === 'picker' || areaSelectionActive ? 'cursor-crosshair' : ''
        }`}
      />

      {/* Clean Floating 3D Controls */}
      <div className="absolute top-3 left-3 z-20 flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          onClick={() => setIs3D((v) => !v)}
          className={`px-2.5 py-1.5 rounded-lg text-xs font-bold border shadow-xs inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            is3D
              ? 'bg-slate-900 text-white border-slate-900'
              : 'bg-white/95 text-slate-800 border-slate-200 hover:bg-white'
          }`}
        >
          <Layers className="w-3.5 h-3.5" />
          <span>{is3D ? '3D' : '2D'}</span>
        </button>

        {mode !== 'picker' && (
          <button
            type="button"
            onClick={handleResetAlmaty}
            className="px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-white/95 text-slate-800 border border-slate-200 hover:bg-white shadow-xs inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5 text-teal-600" />
            <span>Весь Алматы</span>
          </button>
        )}

        <div className="px-2.5 py-1.5 rounded-lg text-[11px] font-medium bg-white/90 text-slate-700 border border-slate-200 shadow-xs inline-flex items-center gap-1.5 whitespace-nowrap shrink-0">
          <Compass className="w-3.5 h-3.5 text-teal-600" />
          <span>{activeEngineLabel}</span>
        </div>
      </div>
    </div>
  );
};
