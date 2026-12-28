import type { APIRoute } from 'astro';
import { getDrivingBansSnapshot } from '../../../config/driving-ban-calendars/runtime.mjs';
import { officialDrivingBansView } from '../../lib/driving-bans/public-view.mjs';
import { mapFeatureFromRule } from '../../lib/driving-bans/restriction-geometry.mjs';

export const prerender = false;

// Future interactive map feed. Geometry is emitted only when a rule already
// carries sourced coordinates. Missing geometry stays null; it is never invented.
export const GET: APIRoute = () => {
  const view = officialDrivingBansView(getDrivingBansSnapshot());
  const features = view.events.map(event => mapFeatureFromRule(event, event.geometry ?? null));
  const body = {
    schema: 'dajc.driving-bans.map/1',
    generated_at: view.generated_at,
    coverage_version: view.coverage_version,
    window: view.window,
    operational_horizon: view.operational_horizon,
    feature_count: features.length,
    features_with_geometry: features.filter(feature => feature.geometry_available).length,
    features,
    note: 'Coordinates appear only when an official source supplied them. A missing geometry is not an open road.',
  };
  return new Response(JSON.stringify(body), {
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'Vercel-CDN-Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' },
  });
};
