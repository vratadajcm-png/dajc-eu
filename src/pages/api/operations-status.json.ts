import type { APIRoute } from 'astro';
import { getCollection } from 'astro:content';
import { canonicalDrivingBans } from '../../../config/driving-ban-calendars/runtime.mjs';
import { dajcEuropeCoverage } from '../../../config/europe-coverage.mjs';
import ownerDecisions from '../../../config/operations-owner-decisions.json';
import { operationsStatus } from '../../lib/operations-status.mjs';
export const prerender = false;
// Contract: docs/OPERATIONS_HUB_INTEGRATION.md. Read-only operational state for the DAJC Operations Hub.
export const GET: APIRoute = async () => {
  const now = new Date();
  const editions = (await getCollection('eu-oversize')).map(({ data }) => ({ targetWeek: data.targetWeek, slug: data.slug, status: data.status, publishedAt: data.publishedAt }));
  const body = operationsStatus({ data: canonicalDrivingBans, coverage: dajcEuropeCoverage, editions, ownerDecisions, now });
  return new Response(JSON.stringify(body), {
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'Vercel-CDN-Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' },
  });
};
