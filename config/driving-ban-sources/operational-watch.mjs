// Watch plan for the two-hour Driving Bans operational monitor.
// Built only from config/europe-coverage.mjs and registries already in this
// repository. It is not a second geographic register and it creates no rules.
import { dajcEuropeCoverage } from '../europe-coverage.mjs';
import { officialAuthorityDomains } from '../official-authority-domains.mjs';
import { oversizeSources } from '../oversize-sources/index.mjs';
import { canonicalDrivingBans } from '../driving-ban-calendars/runtime.mjs';
import { officialLegalPublishers, officialSeedDocuments } from './official-legal-sources.mjs';
import { providerCandidates } from './provider-candidates.mjs';
import { buildOperationalWatchPlan } from '../../src/lib/driving-bans/operational-coverage.mjs';

export const operationalWatchPlan = buildOperationalWatchPlan({
  canonical: canonicalDrivingBans,
  identities: dajcEuropeCoverage,
  oversizeSources,
  legalPublishers: officialLegalPublishers,
  authorityDomains: officialAuthorityDomains,
  providerCandidates,
  officialSeeds: officialSeedDocuments,
});

if (operationalWatchPlan.missing_watch_targets.length) {
  throw new Error(`Operational watch is missing targets for ${operationalWatchPlan.missing_watch_targets.join(',')}`);
}
