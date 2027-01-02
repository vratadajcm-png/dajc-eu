/**
 * Product experience catalogue for customer discovery.
 * Describes the complete intended product, not the current implementation state.
 */
export type ProductKey = 'platform' | 'tar';
export type Capability = { title: string; problem: string; solution: string; systems: string };
export type Group = { title: string; summary: string; features: Capability[] };
const entry = (title: string, problem: string, solution: string, systems: string): Capability => ({ title, problem, solution, systems });

export const platformGroups: Group[] = [
  {
    title: "D-ID & Transport Management",
    summary: "One D-ID links orders, quotations, approvals, milestones and exceptions across authorised organisations.",
    features: [
      entry("Advanced TMS, order lifecycle and controlled changes", "Fragmented workflows and data make d-id & transport management difficult to coordinate.", "One D-ID links orders, quotations, approvals, milestones and exceptions across authorised organisations.", 'Existing specialist systems remain in place; external connections require authorisation and verification.'),
      entry('D-ID: one transport identity', 'The shipper, carrier, permit specialist and driver often work with different reference numbers and document versions.', 'Each transport has one D-ID linking cargo, route, organisations, vehicle combinations, documents, decisions and live execution events. The record preserves who approved each change.', 'Existing TMS and customer order IDs stay intact. DAJC creates the shared reference and permissioned handovers between systems.'),
      entry('Request, quotation and acceptance', 'Transport enquiries, technical clarifications, quotations and commercial approvals can become separated across inboxes and spreadsheets.', 'The complete transport workflow collects the request and cargo requirements, builds a structured quotation, tracks revisions and records acceptance before a controlled order lock.', 'DAJC coordinates the commercial milestone; ERP, CRM and TMS retain their specialist customer and accounting records.'),
      entry('Controlled changes and audit', 'After a route or loading time changes, different parties can act on different versions without a clear owner.', 'Every material change is versioned, sent to the right participants, linked to affected obligations and confirmed under role-based permissions.', 'DAJC complements existing systems with a cross-company decision log rather than rewriting their internal audit histories.'),
      entry('Multi-company roles and customer visibility', 'A customer needs progress, but should not see a carrier’s private costs, subcontractor rates or unrelated orders.', 'Carriers, shippers, dispatchers, permit agents, escorts and drivers work in purpose-specific views with strict organisation and record access.', 'Current company systems remain the source of their own private data; DAJC exchanges only the authorised operational subset.'),
    ],
  },
  {
    title: "Freight & Cargo",
    summary: "Plan ordinary road freight, full and partial loads and multi-stop shipments using shared transport engines.",
    features: [
      entry("FTL, LTL and consolidation", "Fragmented workflows and data make freight & cargo difficult to coordinate.", "Plan ordinary road freight, full and partial loads and multi-stop shipments using shared transport engines.", 'Existing specialist systems remain in place; external connections require authorisation and verification.'),
    ],
  },
  {
    title: "Heavy & Oversized Transport",
    summary: "Coordinate modular combinations, escorts, cargo envelopes and specialist requirements with qualified verification.",
    features: [
      entry("Special transport configurations", "Fragmented workflows and data make heavy & oversized transport difficult to coordinate.", "Coordinate modular combinations, escorts, cargo envelopes and specialist requirements with qualified verification.", 'Existing specialist systems remain in place; external connections require authorisation and verification.'),
    ],
  },
  {
    title: "Permit Intelligence",
    summary: "Track applications, conditions, validity and verified restrictions; only competent authorities issue permits.",
    features: [
      entry("Permit Hub and historical matching", "Fragmented workflows and data make permit intelligence difficult to coordinate.", "Track applications, conditions, validity and verified restrictions; only competent authorities issue permits.", 'Existing specialist systems remain in place; external connections require authorisation and verification.'),
      entry('Permit Hub across jurisdictions', 'Requirements, applications, validity dates and permit conditions differ between countries and are stored in disconnected files or local portals.', 'A transport-linked permit workspace tracks each jurisdiction, required documents, permit status, expiry, restrictions, responsible applicant and supporting evidence.', 'Public authorities and authorised agencies continue to decide and issue permits. DAJC orchestrates applications and stores verified status.'),
      entry('Historical Permit Matching', 'A company may have arranged a similar movement before but cannot easily reuse the right technical facts or supporting documentation.', 'DAJC compares authorised prior permit records against a new load, route, axle configuration, dates and conditions, showing matches and meaningful differences.', 'Historical similarity never makes a prior permit valid for a new movement. Any new issuance requires the competent authority’s rules and authorisation.'),
      entry('Authority-approved automated permit issuance', 'Manual re-entry slows repeatable applications even where a road authority could support structured digital requests.', 'Where an authority explicitly supports it, DAJC can assemble a validated application and use an approved interface to request, receive and attach an issued permit to its D-ID.', 'No private platform grants itself permit-issuing powers. Unsupported jurisdictions follow the normal official process.'),
      entry('Driving bans and movement restrictions', 'Weekend bans, holidays, weight categories, time windows and oversize-specific restrictions are hard to consolidate across countries.', 'The platform checks a transport profile and schedule against a sourced registry and shows each relevant restriction, exemption conditions and its verification status.', 'Official legislation and permits remain decisive. Unknown or out-of-date information is marked as unverified, not as clear to travel.'),
      entry('Evidence and source confidence', 'A map result, a secondary article and an authority notice may disagree without explaining which one is binding.', 'Every legal or operational rule can carry source, publication date, jurisdiction, validity, evidence and review status, with conflicts routed to review.', 'DAJC adds provenance and review workflow instead of presenting AI output as official regulatory approval.'),
    ],
  },
  {
    title: "Fleet & Asset Management",
    summary: "Manage branches, fleets, assignments, availability and equipment records with source and confidence information.",
    features: [
      entry("Fleet structure and dispatch capacity", "Fragmented workflows and data make fleet & asset management difficult to coordinate.", "Manage branches, fleets, assignments, availability and equipment records with source and confidence information.", 'Existing specialist systems remain in place; external connections require authorisation and verification.'),
      entry('Trucks, trailers and modular combinations', 'Fleet systems know the vehicle but may not connect its exact axle, trailer and equipment configuration to this particular oversize job.', 'Carriers configure the truck, trailer, modular axle lines, attachments and capacity constraints, then assign the combination with a history of changes.', 'Existing fleet-management and asset systems keep their master records; DAJC references the effective configuration for the transport.'),
    ],
  },
  {
    title: "Engineering & Digital Twin",
    summary: "Model individual vehicles and equipment, geometry and engineering constraints; qualified specialists validate results.",
    features: [
      entry("Parametric engineering and 3D assets", "Fragmented workflows and data make engineering & digital twin difficult to coordinate.", "Model individual vehicles and equipment, geometry and engineering constraints; qualified specialists validate results.", 'Existing specialist systems remain in place; external connections require authorisation and verification.'),
      entry('Cargo and transport-geometry profile', 'A few missing centimetres or incorrect mass assumptions can invalidate a preliminary route or equipment choice.', 'The load profile stores dimensions, mass, centre-of-gravity information where available, handling requirements and the resulting transport envelope.', 'Engineering calculations and manufacturer specifications stay with the competent specialist; DAJC links approved inputs to the shipment.'),
    ],
  },
  {
    title: "Load Planning, ADR & Cargo Securing",
    summary: "Assess axle reactions, centre of gravity, intermediate loading states, coils, drums, ADR compatibility and securing with human verification.",
    features: [
      entry("2D/3D load planning", "Fragmented workflows and data make load planning, adr & cargo securing difficult to coordinate.", "Assess axle reactions, centre of gravity, intermediate loading states, coils, drums, ADR compatibility and securing with human verification.", 'Existing specialist systems remain in place; external connections require authorisation and verification.'),
    ],
  },
  {
    title: "Route & European Transport Intelligence",
    summary: "Combine licensed, sourced infrastructure and traffic data, bridges, tunnels, parking, borders and private route experience; no guarantee of passage.",
    features: [
      entry("Transport Data Fabric and Route Memory", "Fragmented workflows and data make route & european transport intelligence difficult to coordinate.", "Combine licensed, sourced infrastructure and traffic data, bridges, tunnels, parking, borders and private route experience; no guarantee of passage.", 'Existing specialist systems remain in place; external connections require authorisation and verification.'),
      entry('Route planning and infrastructure clearance', 'A short route can fail because of clearance, bridge constraints, roadworks, axle-load limits or locally restricted hours.', 'The route workspace compares the effective vehicle dimensions and permit conditions with licensed routing and infrastructure data to identify conflicts before approval.', 'Specialist route engines, infrastructure owners and qualified route surveys remain authoritative where required.'),
      entry('Traffic, roadworks and operational risk', 'New restrictions and incidents often reach dispatch through different tools after a route has already been agreed.', 'Relevant DATEX/NAP traffic events and other licensed feeds can be linked to the active route, highlighting affected segments, source age and necessary replanning.', 'DAJC coordinates and prioritises external data; it does not claim to replace official traffic feeds or guarantee that every event is known.'),
      entry('Driving hours, breaks and suitable stopping points', 'A technically passable heavy-haulage route may still be impractical under the crew’s driving/rest obligations and suitable parking options.', 'Scheduling links the journey plan with tachograph-related driving/rest requirements, transport windows and candidate suitable stops.', 'The responsible carrier remains accountable for legal compliance, actual crew records and parking confirmation.'),
    ],
  },
  {
    title: "Dispatch & Driver",
    summary: "Coordinate assignments, tracking, notifications, defects, incidents and proof of delivery with controlled offline synchronisation.",
    features: [
      entry("Operational execution and offline driver workspace", "Fragmented workflows and data make dispatch & driver difficult to coordinate.", "Coordinate assignments, tracking, notifications, defects, incidents and proof of delivery with controlled offline synchronisation.", 'Existing specialist systems remain in place; external connections require authorisation and verification.'),
      entry('Dispatcher workspace and milestone management', 'One dispatcher may coordinate loading, escorts, authorities, driver location, documents and customer updates through separate screens.', 'A unified operational board shows the D-ID, current stage, responsible party, exceptions and decisions awaiting action.', 'Existing TMS dispatch operations can remain in use while DAJC presents shared cross-system milestones.'),
      entry('Driver app with approved route and offline documents', 'A driver may receive the latest permit as a late attachment and have no connectivity at a critical point.', 'The mobile workspace carries the approved assignment, route, required documents, checks and incident reporting, with controlled offline access and synchronisation.', 'It supplements rather than replaces the vehicle navigation device or certified legal documents.'),
      entry('Vehicle defects, incident reports and digital logbook', 'Defects and unexpected issues noted during a journey may remain in calls or informal chat, making follow-up difficult.', 'The driver records a defect, photo or event against the vehicle and transport. Dispatch sees the same structured case and can assign action and resolution.', 'Maintenance and fleet systems can receive the authorised defect record without duplicating the entire workshop workflow.'),
      entry('Live progress and geo-events', 'The customer asks for ETA while dispatch looks in telematics and the driver reports a separate time.', 'With consented and licensed telematics, DAJC links location-based events, approved milestones and exceptions to a transport status view.', 'Tracking providers remain the location source. DAJC controls which location detail each participant is allowed to see.'),
    ],
  },
  {
    title: "Collaboration, Documents & Compliance",
    summary: "Support permissioned collaboration, critical-change verification, eCMR, customs references and eFTI readiness without claiming certification.",
    features: [
      entry("Partner verification and Secure Document Vault", "Fragmented workflows and data make collaboration, documents & compliance difficult to coordinate.", "Support permissioned collaboration, critical-change verification, eCMR, customs references and eFTI readiness without claiming certification.", 'Existing specialist systems remain in place; external connections require authorisation and verification.'),
      entry('Delivery confirmation, e-CMR and final settlement', 'Proof of delivery, damage notes, additional costs and invoices often travel through different approval chains.', 'The closeout record joins delivery evidence, signatures, exceptions, e-CMR/eFTI references where supported, and the final commercial reconciliation.', 'Legally recognised e-document providers and accounting tools perform their respective regulated and financial functions.'),
      entry('Cross-border customs and regulated documents', 'International heavy transport can require customs references, transit records and transport documents kept outside the operational plan.', 'DAJC links NCTS, AES, ICS2, TIR or eTIR references and evidence to a shipment where applicable, keeping filing status and responsibility visible.', 'Customs systems and authorised declarants remain the systems of record. DAJC does not submit declarations without approved integration and authority.'),
    ],
  },
  {
    title: "Commercial, Finance & Billing",
    summary: "Track costs, revenue, margin, invoices and verified payment milestones through authorised providers; no custody of funds.",
    features: [
      entry("Transport economics and settlement", "Fragmented workflows and data make commercial, finance & billing difficult to coordinate.", "Track costs, revenue, margin, invoices and verified payment milestones through authorised providers; no custody of funds.", 'Existing specialist systems remain in place; external connections require authorisation and verification.'),
      entry('Contract, legal pack and payment verification', 'A confirmed transport can still lack a signed document, verified advance payment or an agreed risk responsibility.', 'The transport has an explicit readiness checklist: accepted terms, documents, approvals, contracted payment milestones, exceptions and activation controls.', 'Payment and finance providers process real transactions. DAJC records verified outcomes and never treats an unverified transfer as received.'),
    ],
  },
  {
    title: "AI, Integrations & Data Intelligence",
    summary: "Provider-neutral AI supports cargo intake, document analysis, driver briefings, engineering research and exceptions within D-ID. Scoped APIs, webhooks, enterprise identity and multilingual interfaces preserve existing systems. AI never replaces responsible decisions.",
    features: [
      entry("Integrated AI orchestration and open interfaces", "Fragmented workflows and data make ai, integrations & data intelligence difficult to coordinate.", "Provider-neutral AI supports cargo intake, document analysis, driver briefings, engineering research and exceptions within D-ID. Scoped APIs, webhooks, enterprise identity and multilingual interfaces preserve existing systems. AI never replaces responsible decisions.", 'Existing specialist systems remain in place; external connections require authorisation and verification.'),
      entry('Existing-system preservation and Connector Hub', 'The cost and disruption of replacing TMS, ERP, telematics or document software can be greater than the benefit of adopting a new system.', 'DAJC exposes controlled APIs, webhooks, EDI/file exchange and connector patterns that map existing orders and events into the shared workflow.', 'Companies retain their chosen systems and data ownership; every production connector requires permission, contract and technical validation.'),
      entry('Telematics aggregation', 'Different carriers and subcontractors use different fleet portals, so a transport coordinator has no consistent event model.', 'The hub normalises authorised milestone and vehicle-status events from connected providers into a transport-facing view.', 'Original telematics systems continue to manage devices, raw telemetry and their proprietary functions.'),
      entry('AI operational guidance with cited evidence', 'Planners spend time searching technical rules, manuals, official publications and earlier decisions while uncertainty remains.', 'A sourced assistant helps locate relevant evidence, explain possible options, identify missing information and prepare a reviewable next action.', 'DAJC AI is a separate product; no AI response silently overrides an operator, regulator, engineer or verified source.'),
      entry('Permissioned analytics and quality metrics', 'Transport delays and avoidable manual work are difficult to measure across companies when each system records a different part of the process.', 'DAJC aggregates authorised milestones, exceptions, wait times and missing evidence to reveal process bottlenecks and integration gaps.', 'Commercially sensitive cross-tenant data stays isolated; reports do not expose another company’s private operational records.'),
    ],
  },
];

export const tarGroups: Group[] = [
  {
    title: 'Incident intake and shared case management',
    summary: 'One Recovery Passport connects the request, the responsible parties and the outcome.',
    features: [
      entry('Recovery Passport and incident number', 'One breakdown may have several reference numbers from an assistance centre, tow operator, driver and insurer, with photos and notes in different inboxes.', 'Each job has one incident identity, original source references, a chronological event record, relevant authorisations and versioned field evidence.', 'External case numbers are retained and mapped; assistance and insurer systems remain their own systems of record.'),
      entry('Requests from phone, app, email, web and partners', 'Dispatchers re-enter the same incident from calls, forwarded messages, PDF orders and multiple provider portals.', 'A unified intake converts each source into a structured case with location, vehicle, symptoms, urgency, vehicle accessibility and requester information.', 'The original channel stays usable; approved partner APIs or imports supply information without replacing source systems.'),
      entry('Multi-source Partner Hub', 'Assistance partners expect different acknowledgements and statuses, and a job may be duplicated or changed after the initial request.', 'The Partner Hub tracks incoming source IDs, detects potential duplicates, separates receipt from acceptance and execution, and records retries and cancellations.', 'The partner retains its dispatch and claims process. DAJC connects authorised workflows without pretending a delivered message means an accepted job.'),
      entry('Authorised coverage and consent checks', 'A driver may assume towing is covered while the relevant insurer or assistance organisation has not confirmed entitlement.', 'The case records who authorised the task, coverage decisions, payment conditions and scope changes as distinct events.', 'Only the responsible insurer or partner determines real coverage; DAJC never invents eligibility.'),
      entry('Motorist-facing incident status', 'A stranded customer may repeat their location and situation while calling several parties for an update.', 'Where a participating provider enables it, a customer can give structured incident details and receive permissioned milestone updates.', 'The customer does not bypass an insurer’s emergency or coverage procedures. In an emergency, call the competent emergency services.'),
    ],
  },
  {
    title: 'Dispatch for mixed towing and recovery fleets',
    summary: 'One company operates light and heavy recovery, rotators and service vans together.',
    features: [
      entry('One dispatch board for every job type', 'Small and large jobs can sit in separate applications or spreadsheets even though the same company, crew and capacity are involved.', 'Dispatch sees open incidents, jobs in progress, available crews, assignments and critical deadlines in one board with operational filters.', 'The company is one service-provider organisation, not artificial separate towing and recovery businesses.'),
      entry('Fleet, equipment and crew matching', 'Assigning the nearest truck is not enough when vehicle mass, access, lift requirements, technician qualification and specialist equipment matter.', 'Jobs can specify truck type, payload, winch, crane/rotator, repair van, personnel skills and site conditions; dispatch compares requirements to available resources.', 'Vehicle manufacturers, load charts and qualified recovery engineers retain final technical authority.'),
      entry('Mobile dispatch and field applications', 'Drivers and technicians often receive incomplete instructions and later transfer handwritten notes into the office system.', 'An operational mobile app provides the job, verified location, checklists, updates, images and signatures, including workflows suitable for rugged Zebra tablets.', 'Hardware and mobile management systems remain independent. Supported devices and production SDKs require testing.'),
      entry('Subcontractor and partner network assignment', 'When local capacity is insufficient, dispatchers coordinate another provider by phone and lose visibility of acceptance and completion.', 'Partner organisations receive a permissioned job offer, record acceptance, report work and return supporting evidence within the case.', 'Each partner controls its own crews, equipment and confidential business records.'),
      entry('ETAs and job progress', 'Operators give customers and assistance centres ETAs that become stale when another job, road closure or incident changes the plan.', 'The case shows milestones such as accepted, crew assigned, travelling, on site, loading, moving and completed, along with sourced time estimates.', 'ETAs are estimates based on available source data, not a guaranteed arrival promise.'),
    ],
  },
  {
    title: 'Technical recovery and on-scene safety',
    summary: 'Bring safety notes, technical evidence and field execution into the same case.',
    features: [
      entry('Scene assessment and recovery plan', 'Recovery conditions can change sharply with road gradient, soil, weather, damaged equipment and incident geometry.', 'A structured field assessment captures risks, access, vehicle position, required equipment, scene images and the approved recovery approach.', 'The qualified crew and incident commander remain responsible for site safety and the actual operation.'),
      entry('Winching, anchoring and stability worksheets', 'Technical values may be written on paper or calculated with unrelated tools, leaving assumptions hard to verify later.', 'The recovery workspace supports documented calculations and checklists for line pull, rigging, mechanical advantage, anchors and stability, with input values and review.', 'Manufacturer charts, competent engineering calculations and local safety rules prevail; DAJC is not a substitute for professional judgement.'),
      entry('Bluetooth OBD-II and assisted troubleshooting', 'A mobile service technician may have useful fault codes but need several separate tools to capture them and locate a service procedure.', 'Where compatible, a connected diagnostic adapter can bring codes into the case, alongside licensed manufacturer instructions and traceable technical assistance.', 'Diagnostic access and OEM documents depend on compatible equipment, permission and licensing. Cloud guidance does not claim to repair a vehicle automatically.'),
      entry('Traffic, weather and infrastructure intelligence', 'Recovery safety and equipment routing depend on road closures, heavy rain, wind and secondary incident risks.', 'Licensed DATEX II traffic events, relevant weather products, including Meteosat-derived information, and location context support planning and reassessment.', 'Original national road, meteorological and emergency sources remain authoritative; stale or missing data is labelled.'),
      entry('Location accuracy and navigation links', 'Callers may share an imprecise pin, while heavy recovery trucks need suitable approach and clearance.', 'Case location is captured with provenance and accuracy information, with Galileo-compatible device positioning where supported and links into suitable navigation.', 'Satellite positioning cannot guarantee accuracy or road suitability. Routing remains subject to the vehicle and local conditions.'),
    ],
  },
  {
    title: 'Evidence, documents and handovers',
    summary: 'Capture work once and make the authorised result available to dispatch, partners and billing.',
    features: [
      entry('Digital photos, video, checklists and signatures', 'Before/after pictures, damage notes, customer signatures and intervention times may not be stored under the same claim or order.', 'The field team records timestamped evidence and checklists directly against the case, with controlled versions and access.', 'External insurer and workshop systems can receive the authorised evidence package; original evidence is not automatically public.'),
      entry('Vehicle handover, storage and workshop transfer', 'A job may involve several custody transfers between scene, tow truck, depot, workshop or insurer, with uncertainty over keys and vehicle condition.', 'The case records each handover, receiving party, location, condition, inventory and any outstanding obligations.', 'Physical custody and legal ownership remain with the relevant parties; DAJC documents agreed transfers.'),
      entry('Offline-first field capture', 'Recovery sites may have poor connectivity, so technicians write separate notes that are transferred only later.', 'The mobile workflow stores authorised essential case information locally and queues evidence and status changes for synchronisation with conflict handling.', 'Critical actions still require safe confirmation; loss of coverage must not appear as successful central delivery.'),
      entry('Permissioned partner and insurer reporting', 'An insurer may need a completion report while a subcontractor must not see unrelated business terms or personal information.', 'DAJC produces role-specific event summaries and evidence packs from the same case, with a traceable transmission and acceptance history.', 'Recipients receive only the data justified by their role, contract and relevant privacy rules.'),
    ],
  },
  {
    title: 'Completion, billing and operational insight',
    summary: 'Close the evidence gap between work performed, partner confirmation and final accounts.',
    features: [
      entry('Automatic work records and extra-cost evidence', 'Waiting time, extra manpower, specialist recovery equipment, storage and distance may be recorded inconsistently and disputed later.', 'Time and cost items are attached to the case with the underlying work, rates, evidence and responsible approval.', 'Agreed contracts and tariff schedules determine real charges; DAJC does not automatically create unapproved fees.'),
      entry('Invoicing and accounting integration', 'Dispatch may close an incident before accounts receives the photos, approved work record or accurate cost breakdown.', 'A final verified job record feeds a billable summary and, where connected, the accounting system for invoicing and reconciliation.', 'Accounting, payment gateways and insurer settlement systems remain the financial systems of record.'),
      entry('Partner performance and response-quality analysis', 'An operator may know total jobs but not where assignments, acceptance, documentation or payment approval routinely get delayed.', 'Operational dashboards aggregate permissioned response times, dispatch outcomes, job types, exceptions, quality measures and workload.', 'Statistics respect tenant and partner boundaries; they do not disclose private details of competing providers.'),
      entry('AI support with human operational control', 'A dispatcher may need a quick digest of a complex case and access to the correct recovery guidance during a busy shift.', 'Sourced assistance helps summarise incident history, highlight missing facts and suggest next steps for human review.', 'Safety-critical decisions, coverage confirmation, technical recovery authorisation and payments remain governed by explicit permissions and human accountability.'),
    ],
  },
];
