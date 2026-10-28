import { EventFeed } from './Dashboard.jsx';
export default function AlertHistory() {
  return <><p className="eyebrow">EVENT TRACE</p><h1>Follow the signal.</h1><p className="subtitle">The latest 120 Kafka events observed during this API session. IDs connect each detection to its weather observation.</p><section className="panel"><EventFeed expanded /></section></>;
}
