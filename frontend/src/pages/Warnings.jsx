import { HazardList } from './Dashboard.jsx';
export default function Warnings() {
  return <><p className="eyebrow">DETECTION HISTORY</p><h1>Observed hazards</h1><p className="subtitle">Threshold detections received during this API session. Historical entries are not active official warnings.</p><section className="panel"><HazardList history /></section></>;
}
