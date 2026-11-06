import test from 'node:test';
import assert from 'node:assert/strict';

import {
  processWeatherEvent
} from './processWeatherEvent.mjs';

const weather = (overrides = {}) => ({
  location: 'Calgary',
  observedAt: '2026-11-05T12:00:00Z',
  temperatureC: 20,
  windSpeedKmh: 80,
  source: 'live',
  ...overrides
});

const event = (data, eventId) => ({
  eventType: 'WeatherDataReceived',
  eventId,
  data
});

test('first high wind generates a warning', () => {
  const result = processWeatherEvent(
    event(weather(), 'weather-1')
  );

  assert.equal(result.length, 1);
  assert.equal(result[0].eventType, 'HazardDetected');
  assert.equal(result[0].data.hazardType, 'High wind');
});

test('unchanged high wind generates no duplicate', () => {
  const previous = {
    'High wind': {
      status: 'active',
      severity: 'warning'
    }
  };

  const result = processWeatherEvent(
    event(
      weather({ windSpeedKmh: 90 }),
      'weather-2'
    ),
    previous
  );

  assert.equal(result.length, 0);
});

test('high wind clearing generates one event', () => {
  const previous = {
    'High wind': {
      status: 'active',
      severity: 'warning'
    }
  };

  const result = processWeatherEvent(
    event(
      weather({ windSpeedKmh: 25 }),
      'weather-3'
    ),
    previous
  );

  assert.equal(result.length, 1);
  assert.equal(result[0].eventType, 'HazardCleared');
});

test('a cleared hazard can activate again', () => {
  const previous = {
    'High wind': {
      status: 'clear',
      severity: null
    }
  };

  const result = processWeatherEvent(
    event(
      weather({ windSpeedKmh: 85 }),
      'weather-4'
    ),
    previous
  );

  assert.equal(result[0].eventType, 'HazardDetected');
});

test('severity increases produce an update', () => {
  const previous = {
    'Heavy snowfall forecast': {
      status: 'active',
      severity: 'watch'
    }
  };

  const result = processWeatherEvent(
    event(
      weather({
        windSpeedKmh: 20,
        snowNext24hCm: 30
      }),
      'weather-5'
    ),
    previous
  );

  assert.equal(result.length, 1);
  assert.equal(result[0].eventType, 'HazardUpdated');
});