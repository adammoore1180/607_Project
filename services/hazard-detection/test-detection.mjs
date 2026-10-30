
import { detectHazards } from "./detectHazards.mjs";

const calgaryWeather = {
    location: "Calgary",
    temperatureC: 38,
    windSpeedKmh: 80,
    observedAt: "2026-10-24T14:00:00Z"
};

const edmontonWeather = {
    location: "Edmonton",
    temperatureC: -35,
    windSpeedKmh: 10,
    observedAt: "2026-10-24T14:00:00Z"
};

const lethbridgeWeather = {
    location: "Lethbridge",
    temperatureC: 20,
    windSpeedKmh: 15,
    observedAt: "2026-10-24T14:00:00Z"
};

console.log("Calgary:");
console.log(detectHazards(calgaryWeather));

console.log("Edmonton:");
console.log(detectHazards(edmontonWeather));

console.log("Lethbridge:");
console.log(detectHazards(lethbridgeWeather));
