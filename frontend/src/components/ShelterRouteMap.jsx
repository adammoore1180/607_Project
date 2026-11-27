import { useEffect } from 'react';
import { MapContainer, TileLayer, CircleMarker, Popup, Polyline, useMap } from 'react-leaflet';

function FitRoute({ coordinates }) {
  const map = useMap();
  useEffect(() => {
    if (coordinates?.length > 1) map.fitBounds(coordinates, { padding: [24, 24] });
  }, [coordinates, map]);
  return null;
}

export default function ShelterRouteMap({ route }) {
  if (!route?.coordinates?.length) return null;
  return <div className="shelter-route-map" aria-label="Estimated shelter route map">
    <MapContainer center={route.coordinates[0]} zoom={12} scrollWheelZoom={false} className="dashboard-leaflet-map">
      <FitRoute coordinates={route.coordinates} />
      <TileLayer url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
                 attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors' />
      <Polyline positions={route.coordinates} pathOptions={{ color: '#137e9b', weight: 5 }} />
      <CircleMarker center={[route.origin.latitude, route.origin.longitude]} radius={8}
                    pathOptions={{ color: '#137e9b', fillOpacity: 1 }}><Popup>Starting address</Popup></CircleMarker>
      <CircleMarker center={[route.destination.latitude, route.destination.longitude]} radius={8}
                    pathOptions={{ color: '#d65c37', fillColor: '#d65c37', fillOpacity: 1 }}>
        <Popup>{route.name}</Popup>
      </CircleMarker>
    </MapContainer>
  </div>;
}
