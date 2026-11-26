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
  /** PRO profile: indigo "movie" bubble with a PRO badge. */
  pro?: boolean;
  /** @handle shown under a person pin. */
  handle?: string;
  /** Short hint above the selected spot pin (best light). */
  hint?: string;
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

// Pin markup shared by both map engines (TomTom / Leaflet): the Stitch "Carte" pins.
const PIN_CSS = `
    .z { position: relative; width: 0; height: 0; }
    .pin { position: absolute; transform: translate(-50%, -50%); display: flex; flex-direction: column; align-items: center; cursor: pointer; font-family: sans-serif; }
    .av { position: relative; width: 36px; height: 36px; border-radius: 18px; background: #ffdad3 center/cover no-repeat; color: #b61b00; font-weight: 800; font-size: 14px;
      display: flex; align-items: center; justify-content: center; box-shadow: 0 2px 6px rgba(0,0,0,.3); }
    .av.pro { background: #4648d4; color: #fff; }
    .dot { position: absolute; right: -2px; bottom: -2px; width: 12px; height: 12px; border-radius: 6px; border: 2px solid #fff; box-sizing: border-box; }
    .probadge { position: absolute; top: -6px; right: -10px; background: #6063ee; color: #fffbff; border-radius: 9px; font-size: 9px; font-weight: 800; padding: 1px 4px; }
    .lbl { margin-top: 4px; background: #fff; color: #131b2e; border-radius: 6px; padding: 2px 6px; font-size: 10px; font-weight: 700; box-shadow: 0 1px 3px rgba(0,0,0,.25); white-space: nowrap; }
    .spotpill { display: flex; align-items: center; gap: 4px; background: #fff; color: #131b2e; border-radius: 999px; padding: 4px 8px; font-size: 10px; font-weight: 800; box-shadow: 0 2px 6px rgba(0,0,0,.25); white-space: nowrap; transform: none; }
    .spotpill i { width: 8px; height: 8px; border-radius: 4px; background: #00628d; display: inline-block; }
    .big { transform: translate(-50%, -100%); }
    .big .hint { display: flex; align-items: center; gap: 4px; background: #fff; color: #b61b00; border-radius: 999px; padding: 3px 8px; font-size: 10px; font-weight: 800; box-shadow: 0 2px 6px rgba(0,0,0,.3); margin-bottom: 4px; white-space: nowrap; }
    .big .circle { width: 40px; height: 40px; border-radius: 20px; background: #b61b00; display: flex; align-items: center; justify-content: center; box-shadow: 0 0 0 4px rgba(182,27,0,.2), 0 3px 8px rgba(0,0,0,.35); }
    .big .tip { width: 10px; height: 10px; background: #b61b00; transform: rotate(45deg); margin-top: -5px; }
    .me { width: 18px; height: 18px; border-radius: 9px; background: #1a73e8; border: 3px solid #fff; box-shadow: 0 0 0 5px rgba(26,115,232,.28); }
`;
const PIN_JS = `
    var VIDEOCAM = '<svg width="20" height="20" viewBox="0 0 24 24" fill="#fff"><path d="M17 10.5V7c0-.55-.45-1-1-1H4c-.55 0-1 .45-1 1v10c0 .55.45 1 1 1h12c.55 0 1-.45 1-1v-3.5l4 4v-11l-4 4z"/></svg>';
    var MOVIE = '<svg width="18" height="18" viewBox="0 0 24 24" fill="#fff"><path d="M18 4l2 4h-3l-2-4h-2l2 4h-3l-2-4H8l2 4H7L5 4H4c-1.1 0-1.99.9-1.99 2L2 18c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V4h-4z"/></svg>';
    function esc(t) { return String(t == null ? '' : t).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
    function pinHtml(m) {
      if (m.kind === 'spot') {
        if (m.selected) return '<div class="z"><div class="pin big">' + (m.hint ? '<div class="hint">🌅 ' + esc(m.hint) + '</div>' : '') + '<div class="circle">' + VIDEOCAM + '</div><div class="tip"></div></div></div>';
        return '<div class="z"><div class="pin"><div class="spotpill"><i></i>' + esc(m.label) + '</div></div></div>';
      }
      var ring = m.ringColor ? 'box-shadow:0 0 0 3px ' + m.ringColor + ',0 2px 6px rgba(0,0,0,.3);' : '';
      var inner, cls = 'av';
      if (m.pro) { cls += ' pro'; inner = MOVIE + '<span class="probadge">PRO</span>'; }
      else { inner = m.imageUrl ? '' : esc((m.label || '?').charAt(0).toUpperCase()); }
      var bg = !m.pro && m.imageUrl ? 'background-image:url(' + esc(m.imageUrl) + ');' : '';
      var sel = m.selected ? 'transform:scale(1.2);' : '';
      return '<div class="z"><div class="pin" style="' + sel + '"><div class="' + cls + '" style="' + bg + ring + '">' + inner + (m.pro ? '' : '<i class="dot" style="background:' + esc(m.color) + '"></i>') + '</div><span class="lbl">' + esc(m.handle ? '@' + m.handle : m.label) + '</span></div></div>';
    }
`;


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
    ${PIN_CSS}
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
    ${PIN_JS}
    var map, meMarker, current = [];
    function handle(msg) {
      if (!map || !msg) return;
      if (msg.type === 'markers') {
        current.forEach(function (m) { m.remove(); });
        current = [];
        msg.markers.forEach(function (m) {
          var el = document.createElement('div');
          el.innerHTML = pinHtml(m);
          el.addEventListener('click', function () { post({ type: 'marker-press', id: m.id, kind: m.kind }); });
          current.push(new tt.Marker({ element: el, anchor: 'top-left' }).setLngLat([m.longitude, m.latitude]).addTo(map));
        });
      } else if (msg.type === 'me') {
        if (!meMarker) {
          var me = document.createElement('div');
          me.className = 'me';
          meMarker = new tt.Marker({ element: me }).setLngLat([msg.longitude, msg.latitude]).addTo(map);
        } else meMarker.setLngLat([msg.longitude, msg.latitude]);
      } else if (msg.type === 'fly') {
        var c = map.getCenter(); var far = Math.abs(c.lat - msg.latitude) + Math.abs(c.lng - msg.longitude) > 0.05;
        if (msg.instant || far) map.jumpTo({ center: [msg.longitude, msg.latitude], zoom: msg.zoom || map.getZoom() });
        else map.flyTo({ center: [msg.longitude, msg.latitude], zoom: msg.zoom || map.getZoom() });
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
    ${PIN_CSS}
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
    ${PIN_JS}
    var map, meMarker, current = [];
    function icon(html, cls, size) { return L.divIcon({ html: html, className: '', iconSize: [size, size], iconAnchor: [size / 2, size / 2] }); }
    function handle(msg) {
      if (!map || !msg) return;
      if (msg.type === 'markers') {
        current.forEach(function (m) { map.removeLayer(m); });
        current = [];
        msg.markers.forEach(function (m) {
          var mk = L.marker([m.latitude, m.longitude], { icon: L.divIcon({ html: pinHtml(m), className: '', iconSize: [0, 0] }) }).addTo(map);
          mk.on('click', function () { post({ type: 'marker-press', id: m.id, kind: m.kind }); });
          current.push(mk);
        });
      } else if (msg.type === 'me') {
        if (!meMarker) meMarker = L.marker([msg.latitude, msg.longitude], { icon: icon('<div class="me"></div>', '', 18) }).addTo(map);
        else meMarker.setLatLng([msg.latitude, msg.longitude]);
      } else if (msg.type === 'fly') {
        var far = map.getCenter().distanceTo([msg.latitude, msg.longitude]) > 5000;
        if (msg.instant || far) map.setView([msg.latitude, msg.longitude], msg.zoom || map.getZoom(), { animate: false });
        else map.flyTo([msg.latitude, msg.longitude], msg.zoom || map.getZoom(), { duration: 0.8 });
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
        // The zone may have been resolved before the map finished loading: re-center once on ready.
        send({ type: 'fly', latitude, longitude, instant: true });
        pushAll();
      } else if (data.type === 'marker-press' && data.id && data.kind) onMarkerPress?.({ id: data.id, kind: data.kind });
    },
    [onMarkerPress, pushAll, send, latitude, longitude]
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
