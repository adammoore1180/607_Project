import { useEffect, useMemo, useState  } from 'react';
import { Link } from 'react-router-dom';
import { MapContainer, TileLayer, CircleMarker, Marker, Popup, useMap } from 'react-leaflet';
import L from 'leaflet';
import Icon from './Icons.jsx';

// Approximate municipality centers are solely for browsing city-level detections.
// These are NOT hazard boundary/affected-area coordinates.
export const CITY_CENTERS = {
  Calgary: [51.0447, -114.0719],
  Edmonton: [53.5461, -113.4937],
  Lethbridge: [49.6942, -112.8328],
  Airdrie: [51.2917, -114.0144]
};

const shelterIcon = L.divIcon({
  html: '<span class="shelter-map-marker" aria-hidden="true"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V10Z"/><path d="M9 21v-7h6v7"/></svg></span>',
  className: 'shelter-div-icon', iconSize: [36, 36], iconAnchor: [18, 18]
});

function MapViewport({ city }) {
  const map = useMap();
  useEffect(() => { map.flyTo(CITY_CENTERS[city], 11, { duration: 0.7 }); }, [city, map]);
  return null;
}

function validCoordinate(lat, lon) {
  return typeof lat === 'number' && Number.isFinite(lat) && Math.abs(lat) <= 90 &&
    typeof lon === 'number' && Number.isFinite(lon) && Math.abs(lon) <= 180;
}

export default function DashboardMap({ city, warnings ,shelters = [],
    shelterInfo}) {

  const [showShelters, setShowShelters] = useState(false);

  useEffect(() => {
    setShowShelters(false);
  }, [city]);
  const mappedShelters = useMemo(() => shelters.filter(s => validCoordinate(s.latitude, s.longitude)), [shelters]);

  return <section className="dashboard-panel map-panel" aria-label={`Map of ${city}`}>
    <div className="panel-header map-header">
      <div><div className="eyebrow">GEOGRAPHIC OVERVIEW</div><h2>Situation map</h2></div>
      <span className="map-city-label"><Icon name="pin" size={14}/>{city}, AB</span>
    </div>
    <div className="map-area">
      <MapContainer center={CITY_CENTERS[city]} zoom={11} scrollWheelZoom={false} className="dashboard-leaflet-map">
        <MapViewport city={city}/>
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        {warnings.length > 0 && <CircleMarker center={CITY_CENTERS[city]} radius={50}
          pathOptions={{ color: '#c54c35', fillColor: '#e45f48', fillOpacity: 0.75, weight: 3 }}>
          <Popup>
            <strong>{warnings.length} stored detection{warnings.length === 1 ? '' : 's'} — {city}</strong><br/>
            Approximate city center only. No hazard extent has been provided.
          </Popup>
        </CircleMarker>}
        {shelters
            .filter(s =>
                Number.isFinite(s.latitude) &&
                Number.isFinite(s.longitude)
            )
            .map(shelter => (
                <CircleMarker
                    key={shelter.id}
                    center={[
                      shelter.latitude,
                      shelter.longitude
                    ]}
                    radius={6}
                    pathOptions={{
                      color: '#087f8c',
                      fillColor: '#1faabc',
                      fillOpacity: 1,
                      weight: 2
                    }}
                >
                  <Popup>
                    <strong>{shelter.name}</strong>
                    <p>Capacity: {shelter.capacity ?? 'N/A'}</p>
                    <p>Overnight: {shelter.overnight ?? 'N/A'}</p>
                    <small>
                      Reported: {shelter.asOf}
                      <br />
                      Historical occupancy, not live availability.
                    </small>
                  </Popup>
        </CircleMarker>))}
      </MapContainer>
      <div className="map-overlay-note"><Icon name="info" size={16}/><span>City-level detections only. No hazard boundary or route data is available.</span></div>
    </div>
    <div className="map-legend">
      <span><i className="legend-dot hazard-dot"/>Hazard Detection Area (approx.)</span>
      <span><i className="legend-dot shelter-dot"/>Shelter Location</span>
      <span className="legend-subtext"><Icon name="layers" size={15}/> OpenStreetMap base layer</span>
    </div>
  </section>;
}
