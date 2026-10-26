import { MapContainer, TileLayer, Marker, Popup } from 'react-leaflet';
import L from 'leaflet';

// Leaflet's default marker image breaks under Vite, so we point it at the files ourselves.
import markerIcon from 'leaflet/dist/images/marker-icon.png';
import markerShadow from 'leaflet/dist/images/marker-shadow.png';
L.Marker.prototype.options.icon = L.icon({
  iconUrl: markerIcon,
  shadowUrl: markerShadow,
  iconSize: [25, 41],
  iconAnchor: [12, 41],
});

const CALGARY = [51.0447, -114.0719]; // Leaflet uses [lat, lng] // This will need to be dynamic and gotten from users location

export default function Dashboard() {
  return (
    <>
      <h1>Map</h1>
      {/* The map needs an explicit height (set in styles.css as .map) or it will be invisible. */}
      <MapContainer center={CALGARY} zoom={11} className="map">
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        <Marker position={CALGARY}>
          <Popup>Downtown Calgary</Popup>
        </Marker>
      </MapContainer>

      {/* TODO (exercise 4): replace the hardcoded marker with one per shelter.
          TODO (exercise 6): draw the flood zone with <Polygon /> and a route with <Polyline />. */}
    </>
  );
}
