export type AuditCategoryScore = {
  id: string;
  category: string;
  score: number;
  status: 'Strong' | 'Solid' | 'Moderate' | 'Needs Work' | 'Critical Gap';
  evidence: string;
  unverifiedNotes?: string;
};

export type FeatureImplementationStatus =
  | 'Fully implemented and verified'
  | 'Partially implemented'
  | 'UI present but functionality incomplete'
  | 'Missing entirely'
  | 'Not verifiable from available code/environment';

export type FeatureInventoryItem = {
  id: string;
  area:
    | 'Customer Storefront'
    | 'Customer Account & Profile'
    | 'Checkout & Payments'
    | 'Merchant & Staff Workspace'
    | 'Owner Admin Control'
    | 'Expo Mobile App'
    | 'Backend, AI & Integrations'
    | 'Security, Testing & DevOps';
  feature: string;
  status: FeatureImplementationStatus;
  platforms: 'Web + Expo + Backend' | 'Web + Backend' | 'Expo + Backend' | 'Web Only' | 'Expo Only' | 'Backend Only' | 'None';
  evidence: string;
  gapNote?: string;
};

export type GapReportItem = {
  id: string;
  domain: string;
  severity: 'Critical' | 'High' | 'Medium' | 'Low';
  title: string;
  currentState: string;
  impact: string;
  recommendedFix: string;
  files: string[];
};

export type CustomerProfileCapability = {
  capability: string;
  currentState: FeatureImplementationStatus;
  releaseTarget: 'Release 1 (Immediate)' | 'Release 2 (Next)' | 'Release 3 (Later)';
  businessValue: 'High' | 'Medium' | 'Low';
  implementationCost: 'Low' | 'Medium' | 'High';
  dependencies: string;
  specification: string;
};

export type DiscoveredFeatureRecommendation = {
  id: string;
  title: string;
  tier: 'Essential' | 'Recommended' | 'Optional';
  priority: 'Critical' | 'High' | 'Medium' | 'Low';
  problemSolved: string;
  whyBelikaNeedsIt: string;
  dependencies: string;
};

export type WebExpoComparisonRow = {
  area: string;
  webState: string;
  expoState: string;
  parityStatus: 'Matched' | 'Web Ahead' | 'Expo Ahead' | 'Missing Both';
  recommendation: string;
};

export type TechnicalAuditFinding = {
  id: string;
  category: 'Security & Auth' | 'Data Integrity & Checkout' | 'Architecture & Maintainability' | 'Performance & Offline' | 'Testing & Release';
  severity: 'Critical' | 'High' | 'Medium' | 'Low';
  title: string;
  location: string;
  rootCause: string;
  remediation: string;
};

export type UpgradeRoadmapPhase = {
  phaseNumber: number;
  title: string;
  priority: 'Critical' | 'High' | 'Medium' | 'Low';
  layers: Array<'Backend' | 'Database' | 'Web' | 'Expo' | 'Shared' | 'QA/DevOps'>;
  objective: string;
  problemsSolved: string[];
  affectedModules: string[];
  dependencies: string;
  risksAndCompatibility: string;
  acceptanceCriteria: string[];
};

export type BelikaAuditReportData = {
  reportTitle: string;
  version: string;
  auditDate: string;
  maturityStage: 'Prototype' | 'Functional MVP' | 'Advanced MVP' | 'Production Candidate' | 'Production-ready platform';
  overallScore: number;
  executiveSummary: string;
  scorecard: AuditCategoryScore[];
  featureInventory: FeatureInventoryItem[];
  missingAndGapReport: GapReportItem[];
  customerProfileSpec: {
    summary: string;
    capabilities: CustomerProfileCapability[];
  };
  discoveredFeatures: DiscoveredFeatureRecommendation[];
  webVsExpoComparison: {
    summary: string;
    sharedLogicAnalysis: string;
    architectureRecommendation: string;
    rows: WebExpoComparisonRow[];
  };
  technicalFindings: TechnicalAuditFinding[];
  upgradeRoadmap: UpgradeRoadmapPhase[];
  testResultsAndLimitations: {
    verifiedCommands: [
      {
        command: 'GitHub repository inspection (read-only)',
        result: 'Completed against main; audited source head 5ca855132800b0dd829ddace648def66325271e3.',
        scope: 'Repository metadata, tracked source/config/test files, Supabase backup implementation, Expo configuration, and audit artifacts. No local commands or test suites were executed in this reassessment.',
      },
      {
        command: 'GitHub Actions push workflow for audited commit',
        result: 'FAILED; job metadata returned runner_id 0 and an empty steps list. Root cause undetermined from available metadata.',
        scope: 'Workflow run 50514428133 / job 155865647561. This is not evidence of a code-level test failure, but CI is not green and must be rerun successfully.',
      },
      {
        command: 'Source-level backup and E2E review',
        result: 'Found inconsistent Supabase backup bucket defaults and limited Playwright storefront-only coverage.',
        scope: 'server.ts, serverSupabaseBackup.ts, docs/SUPABASE_FULL_DATABASE_BACKUP.md, tests/supabaseBackup.test.ts, and e2e/mobile-smoke.spec.ts.',
      },
    ],
    unverifiableAreas: [
      'Production Cloud Run secret presence and BELIKA_BACKUP_KEY activation; the local secret-presence script cannot establish deployed secret state.',
      'Supabase Storage bucket existence, privacy policies, uploaded archive integrity, and an actual production download/restore drill.',
      'Current production SQLite catalog counts, orders, staff accounts, and customer data; previous audit counts were not rechecked against the live database.',
      'Real-money Chapa settlement and production webhook callback.',
      'Physical Android EAS APK build and camera/gallery/GPS/back-navigation/external-intent behavior.',
      'The prior report claims of 124/124 Vitest passes, successful TypeScript/build/Expo checks, and 3/3 Playwright checks were not rerun in this pass.',
      'External npm advisory scan and real 3G/4G Lighthouse measurements.',
    ],
  },
};

function sanitizePdfAscii(text: string): string {
  return text
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/\u2022/g, '*')
    .replace(/\u2192/g, '->')
    .replace(/\u00B7/g, '|')
    .replace(/[^\x20-\x7E]/g, ' ');
}

function wrapLine(text: string, maxChars: number): string[] {
  const clean = sanitizePdfAscii(text).replace(/\s+/g, ' ').trim();
  if (!clean) return [''];
  const words = clean.split(' ');
  const lines: string[] = [];
  let current = '';
  for (const word of words) {
    if (!current) {
      if (word.length > maxChars) {
        for (let i = 0; i < word.length; i += maxChars) {
          lines.push(word.slice(i, i + maxChars));
        }
      } else {
        current = word;
      }
    } else if (current.length + 1 + word.length <= maxChars) {
      current = `${current} ${word}`;
    } else {
      lines.push(current);
      if (word.length > maxChars) {
        for (let i = 0; i < word.length; i += maxChars) {
          const chunk = word.slice(i, i + maxChars);
          if (i + maxChars < word.length) {
            lines.push(chunk);
          } else {
            current = chunk;
          }
        }
      } else {
        current = word;
      }
    }
  }
  if (current) lines.push(current);
  return lines;
}

export function generateAuditMarkdownReport(
  report: BelikaAuditReportData = BELIKA_AUDIT_REPORT,
): string {
  const lines: string[] = [];
  lines.push(`# BELIKA — ${report.reportTitle}`);
  lines.push('');
  lines.push(
    `**Audit Date:** ${report.auditDate} | **Version:** ${report.version} | **Maturity Stage:** ${report.maturityStage} | **Overall Score:** ${report.overallScore}/100`,
  );
  lines.push('');
  lines.push('## 1. Executive Summary');
  lines.push(report.executiveSummary);
  lines.push('');

  lines.push('## 2. Independent Scorecard (0–100)');
  lines.push('| Category | Score | Status | Codebase Evidence |');
  lines.push('| --- | ---: | --- | --- |');
  for (const row of report.scorecard) {
    const note = row.unverifiedNotes ? ` *(Unverified: ${row.unverifiedNotes})*` : '';
    lines.push(`| ${row.category} | ${row.score}/100 | ${row.status} | ${row.evidence}${note} |`);
  }
  lines.push('');

  lines.push('## 3. Existing Feature Inventory & Verification Status');
  for (const item of report.featureInventory) {
    lines.push(`- **[${item.status}]** (${item.area} · ${item.platforms}) — **${item.feature}**`);
    lines.push(`  - Evidence: \`${item.evidence}\``);
    if (item.gapNote) lines.push(`  - Gap Note: ${item.gapNote}`);
  }
  lines.push('');

  lines.push('## 4. Missing Feature & Functionality Gap Report');
  for (const gap of report.missingAndGapReport) {
    lines.push(`### [${gap.severity}] ${gap.title} (${gap.domain})`);
    lines.push(`- **Current State:** ${gap.currentState}`);
    lines.push(`- **Business/Technical Impact:** ${gap.impact}`);
    lines.push(`- **Recommended Fix:** ${gap.recommendedFix}`);
    lines.push(`- **Files:** ${gap.files.map((f) => `\`${f}\``).join(', ')}`);
    lines.push('');
  }

  lines.push('## 5. Customer Profile Specification & Phased Rollout');
  lines.push(report.customerProfileSpec.summary);
  lines.push('');
  for (const cap of report.customerProfileSpec.capabilities) {
    lines.push(
      `- **${cap.capability}** — *${cap.releaseTarget}* (Status: ${cap.currentState} | Value: ${cap.businessValue} | Cost: ${cap.implementationCost})`,
    );
    lines.push(`  - Spec: ${cap.specification}`);
    lines.push(`  - Dependencies: ${cap.dependencies}`);
  }
  lines.push('');

  lines.push('## 6. Independently Discovered Additional Features');
  for (const df of report.discoveredFeatures) {
    lines.push(`### ${df.title} [${df.tier} · Priority: ${df.priority}]`);
    lines.push(`- **Problem Solved:** ${df.problemSolved}`);
    lines.push(`- **Why BELIKA Needs It:** ${df.whyBelikaNeedsIt}`);
    lines.push(`- **Dependencies:** ${df.dependencies}`);
    lines.push('');
  }

  lines.push('## 7. Web vs Expo Comparison & Cross-Platform Architecture');
  lines.push(report.webVsExpoComparison.summary);
  lines.push('');
  lines.push(`**Shared Logic Reality:** ${report.webVsExpoComparison.sharedLogicAnalysis}`);
  lines.push('');
  lines.push(`**Architecture Recommendation:** ${report.webVsExpoComparison.architectureRecommendation}`);
  lines.push('');
  lines.push('| Area | Web | Expo | Parity | Recommendation |');
  lines.push('| --- | --- | --- | --- | --- |');
  for (const row of report.webVsExpoComparison.rows) {
    lines.push(`| ${row.area} | ${row.webState} | ${row.expoState} | ${row.parityStatus} | ${row.recommendation} |`);
  }
  lines.push('');

  lines.push('## 8. Technical, Security & Performance Findings');
  for (const tf of report.technicalFindings) {
    lines.push(`### [${tf.severity}] (${tf.category}) ${tf.title}`);
    lines.push(`- **Location:** \`${tf.location}\``);
    lines.push(`- **Root Cause:** ${tf.rootCause}`);
    lines.push(`- **Remediation:** ${tf.remediation}`);
    lines.push('');
  }

  lines.push('## 9. Prioritized Master Upgrade Roadmap');
  for (const ph of report.upgradeRoadmap) {
    lines.push(`### Phase ${ph.phaseNumber}: ${ph.title}`);
    lines.push(
      `**Priority:** ${ph.priority} | **Layers:** ${ph.layers.join(', ')} | **Dependencies:** ${ph.dependencies}`,
    );
    lines.push('');
    lines.push(`**Objective:** ${ph.objective}`);
    lines.push('');
    lines.push('**Problems Solved:**');
    for (const p of ph.problemsSolved) lines.push(`- ${p}`);
    lines.push('');
    lines.push(`**Affected Modules:** ${ph.affectedModules.map((m) => `\`${m}\``).join(', ')}`);
    lines.push('');
    lines.push(`**Risks & Compatibility:** ${ph.risksAndCompatibility}`);
    lines.push('');
    lines.push('**Acceptance Criteria:**');
    for (const ac of ph.acceptanceCriteria) lines.push(`- [ ] ${ac}`);
    lines.push('');
  }

  lines.push('## 10. Test Results & Inspection Limitations');
  lines.push('### Executed Verification Commands');
  for (const cmd of report.testResultsAndLimitations.verifiedCommands) {
    lines.push(`- \`${cmd.command}\` -> **${cmd.result}** (${cmd.scope})`);
  }
  lines.push('');
  lines.push('### Unverified Runtime Areas');
  for (const lim of report.testResultsAndLimitations.unverifiableAreas) {
    lines.push(`- ${lim}`);
  }
  lines.push('');
  return lines.join('\n');
}

function escapePdfLiteral(text: string): string {
  return sanitizePdfAscii(text)
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)');
}

export function generateAuditPdfBytes(
  report: BelikaAuditReportData = BELIKA_AUDIT_REPORT,
): Uint8Array {
  type PdfStyledLine = {
    text: string;
    font: 'F1' | 'F2'; // F1 = Helvetica, F2 = Helvetica-Bold
    size: number;
    gapBefore?: number;
  };

  const docLines: PdfStyledLine[] = [];
  const pushHeading = (text: string, size = 13) => {
    docLines.push({ text: '', font: 'F1', size: 8, gapBefore: 4 });
    for (const line of wrapLine(text, 78)) {
      docLines.push({ text: line, font: 'F2', size });
    }
  };
  const pushSubheading = (text: string) => {
    for (const line of wrapLine(text, 84)) {
      docLines.push({ text: line, font: 'F2', size: 10, gapBefore: 3 });
    }
  };
  const pushBody = (text: string, indent = '') => {
    const maxLen = Math.max(40, 92 - indent.length);
    for (const line of wrapLine(text, maxLen)) {
      docLines.push({ text: `${indent}${line}`, font: 'F1', size: 9.5 });
    }
  };

  docLines.push({ text: `BELIKA - ${report.reportTitle}`, font: 'F2', size: 16 });
  docLines.push({
    text: `Audit Date: ${report.auditDate} | Version: ${report.version} | Stage: ${report.maturityStage} | Score: ${report.overallScore}/100`,
    font: 'F2',
    size: 10,
    gapBefore: 4,
  });

  pushHeading('1. Executive Summary');
  pushBody(report.executiveSummary);

  pushHeading('2. Independent Category Scorecard (0-100)');
  for (const s of report.scorecard) {
    pushSubheading(`${s.category}: ${s.score}/100 (${s.status})`);
    pushBody(s.evidence, '  ');
    if (s.unverifiedNotes) pushBody(`Unverified: ${s.unverifiedNotes}`, '  ');
  }

  pushHeading('3. Existing Feature Inventory');
  for (const fi of report.featureInventory) {
    pushBody(`[${fi.status}] (${fi.area} | ${fi.platforms}) - ${fi.feature}`, '* ');
    pushBody(`Evidence: ${fi.evidence}`, '  ');
    if (fi.gapNote) pushBody(`Gap: ${fi.gapNote}`, '  ');
  }

  pushHeading('4. Missing Features & Gap Analysis');
  for (const g of report.missingAndGapReport) {
    pushSubheading(`[${g.severity}] ${g.title} (${g.domain})`);
    pushBody(`State: ${g.currentState}`, '  ');
    pushBody(`Impact: ${g.impact}`, '  ');
    pushBody(`Fix: ${g.recommendedFix}`, '  ');
  }

  pushHeading('5. Customer Profile Specification');
  pushBody(report.customerProfileSpec.summary);
  for (const c of report.customerProfileSpec.capabilities) {
    pushSubheading(`${c.capability} [${c.releaseTarget}]`);
    pushBody(`Status: ${c.currentState} | Value: ${c.businessValue} | Cost: ${c.implementationCost}`, '  ');
    pushBody(c.specification, '  ');
  }

  pushHeading('6. Independently Discovered Additional Features');
  for (const df of report.discoveredFeatures) {
    pushSubheading(`${df.title} [${df.tier} | Priority: ${df.priority}]`);
    pushBody(`Problem: ${df.problemSolved}`, '  ');
    pushBody(`Why Needed: ${df.whyBelikaNeedsIt}`, '  ');
    pushBody(`Dependencies: ${df.dependencies}`, '  ');
  }

  pushHeading('7. Web vs Expo Comparison & Architecture');
  pushBody(report.webVsExpoComparison.summary);
  pushBody(`Shared Logic: ${report.webVsExpoComparison.sharedLogicAnalysis}`);
  pushBody(`Recommendation: ${report.webVsExpoComparison.architectureRecommendation}`);
  for (const r of report.webVsExpoComparison.rows) {
    pushSubheading(`${r.area} (${r.parityStatus})`);
    pushBody(`Web: ${r.webState}`, '  ');
    pushBody(`Expo: ${r.expoState}`, '  ');
    pushBody(`Action: ${r.recommendation}`, '  ');
  }

  pushHeading('8. Technical, Security & Performance Findings');
  for (const tf of report.technicalFindings) {
    pushSubheading(`[${tf.severity}] ${tf.title} (${tf.category})`);
    pushBody(`Location: ${tf.location}`, '  ');
    pushBody(`Root Cause: ${tf.rootCause}`, '  ');
    pushBody(`Remediation: ${tf.remediation}`, '  ');
  }

  pushHeading('9. Master Prioritized Upgrade Roadmap');
  for (const ph of report.upgradeRoadmap) {
    pushSubheading(`Phase ${ph.phaseNumber}: ${ph.title} [Priority: ${ph.priority}]`);
    pushBody(`Layers: ${ph.layers.join(', ')} | Dependencies: ${ph.dependencies}`, '  ');
    pushBody(`Objective: ${ph.objective}`, '  ');
    for (const p of ph.problemsSolved) pushBody(`- ${p}`, '  ');
    pushBody(`Modules: ${ph.affectedModules.join(', ')}`, '  ');
    pushBody(`Risks: ${ph.risksAndCompatibility}`, '  ');
    for (const ac of ph.acceptanceCriteria) pushBody(`[ ] ${ac}`, '  ');
  }

  pushHeading('10. Verification & Inspection Limitations');
  for (const vc of report.testResultsAndLimitations.verifiedCommands) {
    pushBody(`${vc.command} -> ${vc.result} (${vc.scope})`, '* ');
  }
  for (const lim of report.testResultsAndLimitations.unverifiableAreas) {
    pushBody(`Unverified: ${lim}`, '* ');
  }

  // Paginate onto Letter (612 x 792 pt)
  const pageWidth = 612;
  const pageHeight = 792;
  const marginX = 48;
  const topY = 744;
  const bottomY = 52;

  const pages: string[][] = [];
  let currentOps: string[] = [];
  let cursorY = topY;

  const flushPage = () => {
    if (currentOps.length > 0) {
      pages.push(currentOps);
      currentOps = [];
    }
    cursorY = topY;
  };

  for (const line of docLines) {
    const lineHeight = line.size + 4.2;
    const extra = line.gapBefore ?? 0;
    if (cursorY - extra - lineHeight < bottomY) {
      flushPage();
    }
    cursorY -= extra;
    if (line.text) {
      currentOps.push(
        `BT /${line.font} ${line.size.toFixed(1)} Tf ${marginX} ${cursorY.toFixed(1)} Td (${escapePdfLiteral(line.text)}) Tj ET`,
      );
    }
    cursorY -= lineHeight;
  }
  flushPage();

  if (pages.length === 0) {
    pages.push(['BT /F2 12 Tf 48 744 Td (BELIKA PROJECT AUDIT REPORT) Tj ET']);
  }

  // Build PDF 1.4 objects
  // Obj 1: Catalog
  // Obj 2: Pages
  // Obj 3: Font F1 (Helvetica)
  // Obj 4: Font F2 (Helvetica-Bold)
  // For each page i (0..N-1):
  //   Page obj: 5 + i*2
  //   Content obj: 5 + i*2 + 1
  const pageCount = pages.length;
  const pageIds = pages.map((_, idx) => 5 + idx * 2);

  const objects: string[] = [];
  objects.push('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');
  objects.push(
    `2 0 obj\n<< /Type /Pages /Count ${pageCount} /Kids [${pageIds.map((id) => `${id} 0 R`).join(' ')}] >>\nendobj\n`,
  );
  objects.push(
    '3 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>\nendobj\n',
  );
  objects.push(
    '4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>\nendobj\n',
  );

  for (let i = 0; i < pageCount; i++) {
    const pageObjId = 5 + i * 2;
    const contentObjId = pageObjId + 1;
    const footerOp = `BT /F1 8 Tf ${marginX} 28 Td (BELIKA Owner-Only Audit Report ${report.version} | ${report.auditDate} | Page ${i + 1} of ${pageCount}) Tj ET`;
    const streamBody = [...pages[i], footerOp].join('\n');
    const streamBytesLen = new TextEncoder().encode(streamBody).length;

    objects.push(
      `${pageObjId} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageWidth} ${pageHeight}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${contentObjId} 0 R >>\nendobj\n`,
    );
    objects.push(
      `${contentObjId} 0 obj\n<< /Length ${streamBytesLen} >>\nstream\n${streamBody}\nendstream\nendobj\n`,
    );
  }

  const encoder = new TextEncoder();
  const header = '%PDF-1.4\n';
  const chunks: Uint8Array[] = [encoder.encode(header)];
  const offsets: number[] = [0];
  let byteOffset = chunks[0].length;

  for (const objStr of objects) {
    offsets.push(byteOffset);
    const bytes = encoder.encode(objStr);
    chunks.push(bytes);
    byteOffset += bytes.length;
  }

  const xrefOffset = byteOffset;
  const totalObjects = objects.length + 1;
  const xrefLines: string[] = [`xref\n0 ${totalObjects}\n`, '0000000000 65535 f \n'];
  for (let i = 1; i < totalObjects; i++) {
    xrefLines.push(`${String(offsets[i]).padStart(10, '0')} 00000 n \n`);
  }
  const trailer = `trailer\n<< /Size ${totalObjects} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;
  chunks.push(encoder.encode(xrefLines.join('') + trailer));

  const totalBytes = chunks.reduce((sum, c) => sum + c.length, 0);
  const result = new Uint8Array(totalBytes);
  let pos = 0;
  for (const c of chunks) {
    result.set(c, pos);
    pos += c.length;
  }
  return result;
}
