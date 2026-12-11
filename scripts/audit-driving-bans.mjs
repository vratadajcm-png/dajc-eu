/** Reproducible technical evidence export. This command does NOT verify external law. */
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {resolve,join} from 'node:path';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {migrateCanonicalCoverage} from './lib/geographic-migration.mjs';
import {dajcEuropeCoverage} from '../config/europe-coverage.mjs';
import {buildDrivingBanVerificationPlan,targetedSourceReview} from '../config/driving-ban-calendars/verification.mjs';
import {canonicalDrivingBans, getDrivingBansSnapshot} from '../config/driving-ban-calendars/runtime.mjs';
import {hydrateCanonical,diffCanonical,toIcs,assertSweepRequest,BAN_STATES,VERIFICATION_STATES} from '../src/lib/driving-bans/core.mjs';
import {existsSync} from 'node:fs';
import {buildDrivingBanSourceCatalog} from '../config/driving-ban-sources/index.mjs';
import {catalogToCsv} from '../src/lib/driving-bans/source-registry.mjs';
import {checkRules} from '../src/lib/driving-bans/rule-checks.mjs';
import {evaluateThursdayGate,lastScheduledSlot,renderGateMarkdown} from '../src/lib/driving-bans/thursday-gate.mjs';
import {appendFileSync} from 'node:fs';
import {detectChanges,assessEvidence} from '../src/lib/driving-bans/legal-changes.mjs';
import {listProposals,verifyAuditLog} from '../src/lib/driving-bans/evidence-store.mjs';
import {autoApprovalStatus} from '../src/lib/driving-bans/research/auto-approve.mjs';
import {TECHNICAL_CHECK_COMPLETE,legalReviewStatus,buildJurisdictionReport,jurisdictionReportCsv,renderAuditHtml} from '../src/lib/driving-bans/audit-report.mjs';
const args=process.argv.slice(2);
const option=(name,fallback)=>{const i=args.indexOf(name);if(i<0)return fallback;assert(args[i+1]&&!args[i+1].startsWith('--'),`Missing value: ${name}`);return args[i+1];};
const clock=new Date(option('--clock',new Date().toISOString()));
assert(Number.isFinite(clock.getTime()),'Invalid audit clock');
// A scheduled run is evaluated for its scheduled slot (periods, Thursday rule), never for the wall clock at which a
// delayed run happens to start; freshness is still measured at the run clock.
const schedule=option('--schedule','');
const slot=schedule?lastScheduledSlot(schedule,clock):clock;
const view=getDrivingBansSnapshot(slot);
const mode=option('--mode','validate');
// quick (new evidence) and daily (change comparison) are offline, read-only and run on any day like validate.
const selected=['validate','quick','daily'].includes(mode)?view.jurisdictions.map(j=>j.jurisdiction):assertSweepRequest({mode,jurisdiction:option('--jurisdiction',undefined),urgentSource:option('--urgent-source',undefined),publishedBanId:option('--published-ban-id',undefined)},canonicalDrivingBans,slot);
const out=resolve(option('--output','artifacts/driving-bans'));mkdirSync(out,{recursive:true});
const count=key=>Object.fromEntries((key==='ban_state'?BAN_STATES:VERIFICATION_STATES).map(v=>[v,view.jurisdictions.filter(j=>j[key]===v).length]));
const raw=readFileSync(new URL('../data/driving-bans/canonical.json',import.meta.url));
const previous=option('--previous',null);
const previousMigration=previous?migrateCanonicalCoverage(JSON.parse(readFileSync(previous,'utf8'))):null;
const delta=previousMigration?diffCanonical(hydrateCanonical(previousMigration.data,dajcEuropeCoverage),canonicalDrivingBans):[];
// Only checks recorded at or before the clock count: a delayed or replayed run must never borrow freshness from a later review.
const knownAt=t=>Boolean(t)&&Date.parse(t)<=clock.getTime();
const lastSweep=view.jurisdictions.map(j=>j.last_checked).filter(knownAt).sort().at(-1)||null;
const sweepAgeDays=lastSweep?(clock.getTime()-Date.parse(lastSweep))/86400000:Infinity;
const byState=state=>view.jurisdictions.filter(j=>j.ban_state===state).map(j=>j.jurisdiction);
const summary={dataset_version:view.dataset_version,reviewed_span:canonicalDrivingBans.window,active_window_reviewed:!view.jurisdictions.some(j=>j.coverage_failures.includes('ACTIVE_WINDOW_NOT_REVERIFIED')),last_sweep:lastSweep,sweep_age_days:Number.isFinite(sweepAgeDays)?Math.round(sweepAgeDays*10)/10:null,fully_verified_jurisdictions:view.jurisdictions.filter(j=>j.coverage_complete).map(j=>j.jurisdiction),has_ban:byState('HAS_BAN'),no_ban:byState('NO_BAN'),unknown:byState('UNKNOWN'),generated_at:view.generated_at,window:view.window,tracked:view.jurisdictions.length,verification_state:count('verification_state'),ban_state:count('ban_state'),fully_verified:view.jurisdictions.filter(j=>j.coverage_complete).length,individual_primary_rules:canonicalDrivingBans.rules.filter(r=>r.verification_state==='PRIMARY_VERIFIED'&&r.status==='ACTIVE').length,whole_window_events:view.events.length,upcoming_events:view.upcoming_events.length,complete:view.complete,canonical_sha256:createHash('sha256').update(raw).digest('hex'),mode,selected_jurisdictions:selected,external_source_review_performed:false,note:'Technical validation is not a semantic legal verification or a successful full-registry sweep.',changes:delta,geographic_changes:previousMigration?{removed_jurisdictions:Object.keys(previousMigration.removedReviews),manual_review:previousMigration.manualReview}:null};
// Extended, read-only evidence: Source Registry, semantic checks, expired evidence, review queue and per-jurisdiction overview.
const catalog=buildDrivingBanSourceCatalog(clock.toISOString());
const findings=checkRules(canonicalDrivingBans);
const evidence=assessEvidence(canonicalDrivingBans,{now:clock});
const store=resolve(option('--store','data/driving-bans/staging'));
const proposals=existsSync(join(store,'proposals'))?listProposals(store):[];
const classified=previousMigration?detectChanges(hydrateCanonical(previousMigration.data,dajcEuropeCoverage),canonicalDrivingBans,{detectedAt:clock.toISOString()}):[];
const reviewLog=(canonicalDrivingBans.review_log||[]).filter(r=>knownAt(r.reviewed_at));
const report=buildJurisdictionReport({view,catalog,findings,evidence,proposals});
Object.assign(summary,{technical_check:TECHNICAL_CHECK_COMPLETE,legal_review:legalReviewStatus(view),legal_review_note:'TECHNICAL_CHECK_COMPLETE only means the dataset is consistent; it never refreshes last_verified or last_checked and is not a legal review.',last_legal_verification:view.jurisdictions.map(j=>j.last_verified).filter(knownAt).sort().at(-1)||null,last_full_registry_sweep:reviewLog.filter(r=>r.full_registry_sweep).map(r=>r.reviewed_at).sort().at(-1)||null,last_recorded_review:reviewLog.map(r=>r.reviewed_at).sort().at(-1)||null,verified_jurisdictions:summary.fully_verified,unverified_jurisdictions:view.jurisdictions.length-summary.fully_verified,missing_primary_sources:catalog.summary.without_legal_evidence,rule_check_findings:Object.fromEntries([...new Set(findings.map(f=>f.code))].map(code=>[code,findings.filter(f=>f.code===code).length])),conflicts:findings.filter(f=>f.blocking_state==='CONFLICT').length,expired_evidence:evidence.length,review_queue:{store:existsSync(store)?store:null,proposals:Object.fromEntries([...new Set(proposals.map(p=>p.state))].map(state=>[state,proposals.filter(p=>p.state===state).length])),audit_log:existsSync(store)?verifyAuditLog(store):null},connector_readiness:catalog.summary.integration_status,classified_changes:Object.fromEntries([...new Set(classified.map(c=>c.type))].map(type=>[type,classified.filter(c=>c.type===type).length])),auto_approval:{...autoApprovalStatus(canonicalDrivingBans,clock),note:'Rules approved automatically from official PDF documents (verification_method AUTOMATED) need a human review within 7 days.'}});
const save=(file,value)=>writeFileSync(join(out,file),typeof value==='string'?value:JSON.stringify(value,null,2)+'\n');
save('source-catalog.json',catalog);save('source-catalog.csv',catalogToCsv(catalog));save('rule-checks.json',findings);save('evidence-findings.json',evidence);save('review-queue.json',proposals.map(p=>({proposal_id:p.proposal_id,state:p.state,jurisdiction:p.submission.jurisdiction,synthetic:p.submission.synthetic,findings:p.findings.map(f=>f.code)})));save('jurisdiction-report.json',report);save('jurisdiction-report.csv',jurisdictionReportCsv(report));if(previousMigration)save('classified-changes.json',classified);
save('summary.json',summary);save('coverage.json',view.jurisdictions);save('snapshot.json',view);save('driving-bans.ics',toIcs(view));save('driving-bans-history.ics',toIcs(view,{upcoming:false}));
save('verification-plan.json',buildDrivingBanVerificationPlan(clock));
save('targeted-source-review.json',targetedSourceReview);
const cell=v=>'"'+String(v??'').replaceAll('"','""')+'"';
const headers=['jurisdiction','name','from','to','verification_state','ban_state','last_checked','last_verified','coverage_complete','event_count','source_urls','coverage_failures'];
const rows=view.jurisdictions.map(j=>[j.jurisdiction,j.name,j.period.from,j.period.to,j.verification_state,j.ban_state,j.last_checked,j.last_verified,j.coverage_complete,j.event_count,j.source_ids.map(id=>view.sources.find(s=>s.source_id===id)?.url).filter(Boolean).join(' | '),j.coverage_failures.join(' | ')]);
save('coverage.csv','\uFEFF'+[headers,...rows].map(row=>row.map(cell).join(',')).join('\r\n')+'\r\n');
save('audit-report.html',renderAuditHtml(summary,report));
// Thursday gate: current and next month separately; the 12-month outlook is a metric only.
const maxAge=option('--max-sweep-age-days',null);
const gate=evaluateThursdayGate(view,canonicalDrivingBans,{runAt:clock,slot,maxSweepAgeDays:maxAge===null?8:Number(maxAge),boundaryDueDays:Number(option('--boundary-due-days','7')),boundaryWarnDays:Number(option('--boundary-warn-days','14'))});
summary.gate={result:gate.result,reasons:gate.reasons,warnings:gate.warnings,evaluated_slot:gate.evaluated_slot,current_month:{month:gate.current_month.month,state:gate.current_month.state,counts:gate.current_month.counts},next_month:{month:gate.next_month.month,state:gate.next_month.state,counts:gate.next_month.counts,review_due:gate.next_month.review_due},oldest_check_age_days:gate.sweep.oldest_check_age_days};
save('gate.json',gate);save('gate.md',renderGateMarkdown(gate));save('summary.json',summary);
console.log(JSON.stringify(summary,null,2));
if(args.includes('--require-complete')&&!view.complete)process.exitCode=2;
if(maxAge!==null){
  if(process.env.GITHUB_STEP_SUMMARY)appendFileSync(process.env.GITHUB_STEP_SUMMARY,renderGateMarkdown(gate)+'\n');
  for(const w of gate.warnings)console.log(`::warning title=Driving Bans next month review due::${w}`);
  if(gate.result==='FAIL'){console.error(`Driving Bans Thursday gate FAIL: ${gate.reasons.join('; ')}`);process.exitCode=3;}
}
// Automatic approvals past their human-review deadline (docs/DRIVING_BANS_RESEARCH.md).
if(args.includes('--fail-on-overdue-auto-review')&&summary.auto_approval.overdue.length){console.error(`Automatic approvals overdue for human review: ${summary.auto_approval.overdue.map(r=>r.ban_id).join(', ')}`);process.exitCode=4;}
