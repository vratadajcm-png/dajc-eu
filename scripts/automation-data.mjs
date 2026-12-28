#!/usr/bin/env node
import { loadAutomationData, saveAutomationData } from './lib/automation-data.mjs';

try {
  const [action, kind, extra] = process.argv.slice(2);
  if (!['load', 'save'].includes(action) || !['findings', 'x', 'linkedin', 'driving-bans-monitor', 'driving-bans-two-hour'].includes(kind) || extra) throw new Error('Usage: node scripts/automation-data.mjs load|save findings|x|linkedin|driving-bans-monitor|driving-bans-two-hour');
  if (action === 'load') loadAutomationData(kind);
  else saveAutomationData(kind);
} catch (error) {
  console.error(`::error::Automation data: ${error.message}`);
  process.exitCode = 1;
}
