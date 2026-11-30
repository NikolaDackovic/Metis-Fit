import type { PublicClubDto } from '@grit/validation';
import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { createElement, useEffect, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { Platform, StyleSheet, View } from 'react-native';
import { api } from '@/lib/api';
import { color, radius } from '@/theme';

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/**
 * Every gym on the platform as a pin on a map (OpenStreetMap, free, no key). A pin shows the
 * gym's name with a button to its page. The map is a small page of its own (Leaflet) inside the
 * app; it tells the app which gym was chosen. Web only for now (the store app comes later).
 */
export function GymsMap({ gyms }: { gyms: PublicClubDto[] }) {
  const { t } = useTranslation();
  const pins = gyms.filter((g) => g.lat != null && g.lng != null);

  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const onMessage = (e: MessageEvent) => {
      const d = e.data as { type?: string; slug?: string } | null;
      if (d?.type === 'metis-gym' && typeof d.slug === 'string')
        router.push({ pathname: '/gym/[slug]', params: { slug: d.slug } });
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, []);

  const html = useMemo(() => {
    const data = JSON.stringify(
      pins.map((g) => ({
        s: g.slug,
        n: g.name,
        c: g.city ?? '',
        a: g.address ?? '',
        lat: g.lat,
        lng: g.lng,
      })),
      // Never let a gym name close the script tag of the map page.
    ).replace(/</g, '\\u003c');
    const accent = color.accent[500];
    const open = esc(t('app.gym.open_page'));
    return `<!doctype html><html><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css">
<style>
html,body,#m{margin:0;height:100%;background:#111}
.leaflet-tile-pane{filter:invert(1) hue-rotate(180deg) brightness(.85) contrast(.9)}
.pin{width:26px;height:26px;border-radius:50%;background:${accent};border:3px solid #fff;box-shadow:0 2px 8px rgba(0,0,0,.5)}
.leaflet-popup-content-wrapper{border-radius:12px;font-family:Helvetica,Arial,sans-serif}
.leaflet-popup-content{margin:12px 14px}
.n{font-weight:700;font-size:15px;color:#111}.c{font-size:12px;color:#555;margin:2px 0 8px}
button{background:${accent};color:#0A0A0A;border:0;border-radius:8px;padding:8px 12px;font-weight:700;font-size:13px;width:100%}
</style></head><body><div id="m"></div>
<script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
<script>
var gyms=${data};
var map=L.map('m',{zoomControl:true,attributionControl:true}).setView([44.2,20.9],6);
L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,attribution:'&copy; OpenStreetMap'}).addTo(map);
var icon=L.divIcon({className:'',html:'<div class="pin"></div>',iconSize:[26,26],iconAnchor:[13,13],popupAnchor:[0,-12]});
var pts=[];
gyms.forEach(function(g){
  var el=document.createElement('div');
  el.innerHTML='<div class="n"></div><div class="c"></div><button>${open}</button>';
  el.querySelector('.n').textContent=g.n;
  el.querySelector('.c').textContent=g.a||g.c;
  el.querySelector('button').onclick=function(){parent.postMessage({type:'metis-gym',slug:g.s},'*');};
  L.marker([g.lat,g.lng],{icon:icon,title:g.n}).addTo(map).bindPopup(el);
  pts.push([g.lat,g.lng]);
});
if(pts.length>1)map.fitBounds(pts,{padding:[30,30],maxZoom:13});else if(pts.length===1)map.setView(pts[0],13);
</script></body></html>`;
  }, [pins, t]);

  if (Platform.OS !== 'web' || pins.length === 0) return null;
  return (
    <View style={styles.box}>
      {createElement('iframe', {
        title: t('app.gym.map_title'),
        srcDoc: html,
        style: { border: 0, width: '100%', height: '100%' },
        loading: 'lazy',
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    height: 260,
    borderRadius: radius.md,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: color.border.subtle,
    backgroundColor: color.bg.surface2,
  },
});

/** The map with every gym on the platform (loads the list itself). */
export function AllGymsMap() {
  const all = useQuery({
    queryKey: ['public', 'clubs', ''],
    queryFn: () => api.get<PublicClubDto[]>('/public/clubs'),
  });
  return <GymsMap gyms={all.data ?? []} />;
}
