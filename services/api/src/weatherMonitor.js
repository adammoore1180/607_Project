import { randomUUID } from 'node:crypto';

import {
    coordinates,
    getCurrentWeather
} from './liveWeather.js';

import { sendWeatherEvent } from './kafka.js';

export function startWeatherMonitor() {
    const intervalMs = Number(
        process.env.WEATHER_POLL_INTERVAL_MS ?? 900000
    );

    if (
        !Number.isFinite(intervalMs) ||
        intervalMs < 60000
    ) {
        throw new Error(
            'Weather poll interval must be >= 60000 ms'
        );
    }

    let working = false;
    let stopped = false;

    const poll = async () => {
        if (working || stopped) return;

        working = true;

        try {
            await Promise.all(
                Object.keys(coordinates).map(async city => {
                try {
                    const controller = new AbortController();

                    const timeout = setTimeout(
                            () => controller.abort(),
                        12000
                );

                    let weather;

                    try {
                        weather = await getCurrentWeather(
                            city,
                            controller.signal
                        );
                    } finally {
                        clearTimeout(timeout);
                    }

                    await sendWeatherEvent({
                        eventType: 'WeatherDataReceived',
                        eventId: randomUUID(),

                        data: {
                            ...weather,
                        source: 'live'
                    }
                });

                } catch (error) {
                    console.error(
                        `Weather polling failed for ${city}:`,
                        error.message
                    );
                }
            })
        );

        } finally {
            working = false;
        }
    };

    const timer = setInterval(() => {
            poll().catch(console.error);
}, intervalMs);

    // First weather check on startup.
    poll().catch(console.error);

    // Return a cleanup function.
    return () => {
        stopped = true;
        clearInterval(timer);
    };
}