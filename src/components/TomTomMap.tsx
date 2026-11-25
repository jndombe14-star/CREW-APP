import { useCallback, useEffect, useMemo, useRef } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { WebView } from 'react-native-webview';

export type MapMarker = {
  id: string;
  kind: 'person' | 'spot';
  latitude: number;
  longitude: number;
  /** Border color of a person marker (availability). */
  color: string;
  /** Extra outer ring (upcoming booking). */
  ringColor?: string;
  label: string;
  imageUrl?: string | null;
  selected?: boolean;
};

type Props = {
  /** Initial center — later changes fly the camera there. */
  latitude: number;
  longitude: number;
  me?: { latitude: number; longitude: number } | null;
  markers: MapMarker[];
  onMarkerPress?: (marker: { id: string; kind: 'person' | 'spot' }) => void;
  height?: number;
  zoom?: number;
};

const TOMTOM_KEY = process.env.EXPO_PUBLIC_TOMTOM_API_KEY;

// One HTML page for both platforms (WebView on native, iframe on web). The page is built once;
// markers / position / camera are pushed in afterwards, so the map never reloads when data moves.
function buildHtml(latitude: number, longitude: number, zoom: number) {
  return `<!DOCTYPE html>
<html>
<head>
  <meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no" />
  <link rel="stylesheet" href="https://api.tomtom.com/maps-sdk-for-web/cdn/6.x/6.25.0/maps/maps.css" />
  <style>
    html, body, #map { margin: 0; padding: 0; width: 100%; height: 100%; background: #eaedff; font-family: sans-serif; }
    .crew-person { width: 38px; height: 38px; border-radius: 19px; border: 3px solid #999; background: #fff center/cover no-repeat;
      box-sizing: border-box; display: flex; align-items: center; justify-content: center; font-weight: 700; font-size: 14px; color: #4648d4;
      box-shadow: 0 2px 6px rgba(0,0,0,.3); cursor: pointer; }
    .crew-person.sel { transform: scale(1.25); z-index: 5; }
    .crew-spot { width: 34px; height: 34px; border-radius: 10px; background: #4648d4; color: #fff; display: flex; align-items: center;
      justify-content: center; font-size: 17px; border: 2px solid #fff; box-shadow: 0 2px 6px rgba(0,0,0,.3); cursor: pointer; }
    .crew-spot.sel { background: #b61b00; transform: scale(1.25); z-index: 5; }
    .crew-me { width: 18px; height: 18px; border-radius: 9px; background: #1a73e8; border: 3px solid #fff; box-shadow: 0 0 0 5px rgba(26,115,232,.28); }
  </style>
</head>
<body>
  <div id="map"></div>
  <script src="https://api.tomtom.com/maps-sdk-for-web/cdn/6.x/6.25.0/maps/maps-web.min.js"></script>
  <script>
    function post(msg) {
      if (window.ReactNativeWebView) window.ReactNativeWebView.postMessage(JSON.stringify(msg));
      else window.parent.postMessage(msg, '*');
    }
    var map, meMarker, current = [];
    function handle(msg) {
      if (!map || !msg) return;
      if (msg.type === 'markers') {
        current.forEach(function (m) { m.remove(); });
        current = [];
        msg.markers.forEach(function (m) {
          var el = document.createElement('div');
          if (m.kind === 'spot') {
            el.className = 'crew-spot' + (m.selected ? ' sel' : '');
            el.textContent = '📸';
          } else {
            el.className = 'crew-person' + (m.selected ? ' sel' : '');
            el.style.borderColor = m.color;
            if (m.ringColor) el.style.boxShadow = '0 0 0 3px ' + m.ringColor + ', 0 2px 6px rgba(0,0,0,.3)';
            if (m.imageUrl) el.style.backgroundImage = 'url(' + m.imageUrl + ')';
            else el.textContent = (m.label || '?').charAt(0).toUpperCase();
          }
          el.addEventListener('click', function () { post({ type: 'marker-press', id: m.id, kind: m.kind }); });
          current.push(new tt.Marker({ element: el }).setLngLat([m.longitude, m.latitude]).addTo(map));
        });
      } else if (msg.type === 'me') {
        if (!meMarker) {
          var me = document.createElement('div');
          me.className = 'crew-me';
          meMarker = new tt.Marker({ element: me }).setLngLat([msg.longitude, msg.latitude]).addTo(map);
        } else meMarker.setLngLat([msg.longitude, msg.latitude]);
      } else if (msg.type === 'fly') {
        map.flyTo({ center: [msg.longitude, msg.latitude], zoom: msg.zoom || map.getZoom() });
      }
    }
    window.handle = handle;
    window.addEventListener('message', function (e) { if (e.data && e.data.type) handle(e.data); });
    document.addEventListener('message', function (e) { try { handle(JSON.parse(e.data)); } catch (err) {} });
    try {
      map = new tt.map({ key: '${TOMTOM_KEY ?? ''}', container: 'map', center: [${longitude}, ${latitude}], zoom: ${zoom} });
      map.addControl(new tt.NavigationControl());
      map.on('load', function () { post({ type: 'ready' }); });
    } catch (e) {
      post({ type: 'error', message: String(e) });
    }
  </script>
</body>
</html>`;
}

// Key-less engine: Leaflet + OpenStreetMap tiles. Same message protocol as the TomTom page above, so
// the rest of the app is unchanged. OSM's public tile servers are meant for light use (dev, demos):
// for a production launch, set EXPO_PUBLIC_TOMTOM_API_KEY or swap the tile URL for a paid provider.
function buildLeafletHtml(latitude: number, longitude: number, zoom: number) {
  return `<!DOCTYPE html>
<html>
<head>
  <meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no" />
  <link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css" />
  <style>
    html, body, #map { margin: 0; padding: 0; width: 100%; height: 100%; background: #eaedff; font-family: sans-serif; }
    .crew-person { width: 38px; height: 38px; border-radius: 19px; border: 3px solid #999; background: #fff center/cover no-repeat;
      box-sizing: border-box; display: flex; align-items: center; justify-content: center; font-weight: 700; font-size: 14px; color: #4648d4;
      box-shadow: 0 2px 6px rgba(0,0,0,.3); cursor: pointer; }
    .crew-person.sel { transform: scale(1.25); }
    .crew-spot { width: 34px; height: 34px; border-radius: 10px; background: #4648d4; color: #fff; display: flex; align-items: center;
      justify-content: center; font-size: 17px; border: 2px solid #fff; box-shadow: 0 2px 6px rgba(0,0,0,.3); cursor: pointer; }
    .crew-spot.sel { background: #b61b00; transform: scale(1.25); }
    .crew-me { width: 18px; height: 18px; border-radius: 9px; background: #1a73e8; border: 3px solid #fff; box-shadow: 0 0 0 5px rgba(26,115,232,.28); }
    .leaflet-div-icon { background: none; border: 0; }
  </style>
</head>
<body>
  <div id="map"></div>
  <script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
  <script>
    function post(msg) {
      if (window.ReactNativeWebView) window.ReactNativeWebView.postMessage(JSON.stringify(msg));
      else window.parent.postMessage(msg, '*');
    }
    var map, meMarker, current = [];
    function icon(html, cls, size) { return L.divIcon({ html: html, className: '', iconSize: [size, size], iconAnchor: [size / 2, size / 2] }); }
    function handle(msg) {
      if (!map || !msg) return;
      if (msg.type === 'markers') {
        current.forEach(function (m) { map.removeLayer(m); });
        current = [];
        msg.markers.forEach(function (m) {
          var el;
          if (m.kind === 'spot') {
            el = '<div class="crew-spot' + (m.selected ? ' sel' : '') + '">📸</div>';
          } else {
            var style = 'border-color:' + m.color + ';';
            if (m.ringColor) style += 'box-shadow:0 0 0 3px ' + m.ringColor + ',0 2px 6px rgba(0,0,0,.3);';
            if (m.imageUrl) style += 'background-image:url(' + m.imageUrl + ');';
            var inner = m.imageUrl ? '' : (m.label || '?').charAt(0).toUpperCase();
            el = '<div class="crew-person' + (m.selected ? ' sel' : '') + '" style="' + style + '">' + inner + '</div>';
          }
          var mk = L.marker([m.latitude, m.longitude], { icon: icon(el, '', m.kind === 'spot' ? 34 : 38) }).addTo(map);
          mk.on('click', function () { post({ type: 'marker-press', id: m.id, kind: m.kind }); });
          current.push(mk);
        });
      } else if (msg.type === 'me') {
        if (!meMarker) meMarker = L.marker([msg.latitude, msg.longitude], { icon: icon('<div class="crew-me"></div>', '', 18) }).addTo(map);
        else meMarker.setLatLng([msg.latitude, msg.longitude]);
      } else if (msg.type === 'fly') {
        map.flyTo([msg.latitude, msg.longitude], msg.zoom || map.getZoom(), { duration: 0.8 });
      }
    }
    window.handle = handle;
    window.addEventListener('message', function (e) { if (e.data && e.data.type) handle(e.data); });
    document.addEventListener('message', function (e) { try { handle(JSON.parse(e.data)); } catch (err) {} });
    try {
      map = L.map('map', { zoomControl: true }).setView([${latitude}, ${longitude}], ${zoom});
      L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© OpenStreetMap' }).addTo(map);
      post({ type: 'ready' });
    } catch (e) {
      post({ type: 'error', message: String(e) });
    }
  </script>
</body>
</html>`;
}

export function TomTomMap({ latitude, longitude, me, markers, onMarkerPress, height = 300, zoom = 12 }: Props) {
  const webviewRef = useRef<WebView>(null);
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const readyRef = useRef(false);
  const initial = useRef({ latitude, longitude });
  const html = useMemo(
    () => (TOMTOM_KEY ? buildHtml : buildLeafletHtml)(initial.current.latitude, initial.current.longitude, zoom),
    [zoom]
  );

  const send = useCallback((message: object) => {
    if (!readyRef.current) return;
    if (Platform.OS === 'web') iframeRef.current?.contentWindow?.postMessage(message, '*');
    else webviewRef.current?.injectJavaScript(`window.handle(${JSON.stringify(message)}); true;`);
  }, []);

  const markersJson = JSON.stringify(markers);
  const pushAll = useCallback(() => {
    send({ type: 'markers', markers: JSON.parse(markersJson) });
    if (me) send({ type: 'me', latitude: me.latitude, longitude: me.longitude });
  }, [markersJson, me?.latitude, me?.longitude, send]);

  useEffect(() => {
    pushAll();
  }, [pushAll]);

  useEffect(() => {
    send({ type: 'fly', latitude, longitude });
  }, [latitude, longitude, send]);

  const onMessage = useCallback(
    (data: { type?: string; id?: string; kind?: 'person' | 'spot' }) => {
      if (data.type === 'ready') {
        readyRef.current = true;
        pushAll();
      } else if (data.type === 'marker-press' && data.id && data.kind) onMarkerPress?.({ id: data.id, kind: data.kind });
    },
    [onMarkerPress, pushAll]
  );

  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const handler = (event: MessageEvent) => {
      if (event.source === iframeRef.current?.contentWindow) onMessage(event.data ?? {});
    };
    window.addEventListener('message', handler);
    return () => window.removeEventListener('message', handler);
  }, [onMessage]);

  if (Platform.OS === 'web') {
    return (
      <iframe
        ref={iframeRef}
        srcDoc={html}
        style={{ width: '100%', height, border: 0, borderRadius: 16 }}
        title="Carte CREW"
      />
    );
  }

  return (
    <View style={[styles.container, { height }]}>
      <WebView
        ref={webviewRef}
        originWhitelist={['*']}
        source={{ html }}
        style={styles.webview}
        onMessage={(event) => {
          try {
            onMessage(JSON.parse(event.nativeEvent.data));
          } catch {
            // ignore malformed messages
          }
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { borderRadius: 16, overflow: 'hidden' },
  webview: { flex: 1 },
});
