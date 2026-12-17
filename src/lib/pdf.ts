import { jsPDF } from 'jspdf';

export function downloadDecisionReportPdf(params: {
  meetingTitle: string;
  meetingObjective: string;
  report: any;
}) {
  const { meetingTitle, meetingObjective, report } = params;
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'pt',
    format: 'a4',
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 44;
  const maxWidth = pageWidth - margin * 2;
  let y = 50;

  const checkPageBreak = (neededHeight: number = 60) => {
    if (y + neededHeight > pageHeight - 50) {
      doc.addPage();
      y = 50;
    }
  };

  // Header Banner
  doc.setFillColor(12, 18, 32);
  doc.rect(0, 0, pageWidth, 96, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.text('DECISIONVERSE — EXECUTIVE BOARDROOM REPORT', margin, 38);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(148, 163, 184);
  doc.text(`Generated: ${new Date().toUTCString()}  |  Confidence: ${report.confidence_level || 'High'}`, margin, 58);
  doc.text(`Objective: ${(meetingObjective || '').slice(0, 95)}`, margin, 76);

  y = 122;

  const addSectionTitle = (title: string) => {
    checkPageBreak(50);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.setTextColor(30, 58, 138);
    doc.text(title.toUpperCase(), margin, y);
    y += 6;
    doc.setDrawColor(203, 213, 225);
    doc.line(margin, y, pageWidth - margin, y);
    y += 16;
  };

  const addParagraph = (text: string, fontSize = 10, bold = false) => {
    doc.setFont('helvetica', bold ? 'bold' : 'normal');
    doc.setFontSize(fontSize);
    doc.setTextColor(30, 41, 59);
    const lines = doc.splitTextToSize(String(text || ''), maxWidth);
    checkPageBreak(lines.length * (fontSize + 4) + 10);
    doc.text(lines, margin, y);
    y += lines.length * (fontSize + 4) + 8;
  };

  // Meeting Title
  addParagraph(`Meeting: ${meetingTitle}`, 13, true);

  // 1. Executive Summary
  addSectionTitle('1. Executive Summary');
  addParagraph(report.executive_summary || '');

  // 2. Business Problem
  addSectionTitle('2. Business Problem & Context');
  addParagraph(report.business_problem || '');

  // 3. Key Findings
  addSectionTitle('3. Key Verified Findings');
  const keyFindings = Array.isArray(report.key_findings) ? report.key_findings : [];
  for (const item of keyFindings) {
    addParagraph(`• ${item}`, 10);
  }

  // 4. Individual Executive Perspectives
  addSectionTitle('4. Individual AI Executive Perspectives');
  const perspectives = Array.isArray(report.executive_perspectives) ? report.executive_perspectives : [];
  for (const p of perspectives) {
    addParagraph(`${p.name} (${p.title}) — Verdict: ${p.verdict}`, 10, true);
    addParagraph(p.summary, 9.5);
  }

  // 5. Consensus & Debate
  addSectionTitle('5. Areas of Agreement & Productive Disagreement');
  const agreements = Array.isArray(report.agreements) ? report.agreements : [];
  const disagreements = Array.isArray(report.disagreements) ? report.disagreements : [];
  addParagraph('Consensus Aligned:', 10, true);
  for (const a of agreements) {
    addParagraph(`  + ${a}`, 9.5);
  }
  addParagraph('Debated Tensions & Trade-Offs:', 10, true);
  for (const d of disagreements) {
    addParagraph(`  ! ${d}`, 9.5);
  }

  // 6. Final Recommendation
  addSectionTitle('6. Final Boardroom Recommendation');
  addParagraph(report.final_recommendation || '', 10.5, true);

  // 7. Risks & Mitigations
  addSectionTitle('7. Risks, Uncertainties & Guardrails');
  const risks = Array.isArray(report.risks_and_uncertainties) ? report.risks_and_uncertainties : [];
  for (const r of risks) {
    addParagraph(`• [${r.impact || 'High'} Risk] ${r.risk} -> Mitigation: ${r.mitigation}`, 9.5);
  }

  // 8. Actionable 30-60-90 Next Steps
  addSectionTitle('8. Actionable 30-60-90 Day Execution Roadmap');
  const steps = Array.isArray(report.actionable_next_steps) ? report.actionable_next_steps : [];
  for (const s of steps) {
    addParagraph(`${s.phase} | Owner: ${s.owner}`, 10, true);
    addParagraph(`Milestone: ${s.milestone} (Target KPI: ${s.kpi})`, 9.5);
  }

  // 9. Supporting Evidence & Citations
  const evidence = Array.isArray(report.supporting_evidence) ? report.supporting_evidence : [];
  if (evidence.length > 0) {
    addSectionTitle('9. Supporting Evidence & Citations');
    for (const ev of evidence.slice(0, 8)) {
      addParagraph(`• ${ev.title} (${ev.url})`, 9);
    }
  }

  // Fiduciary Disclaimer
  checkPageBreak(60);
  y += 8;
  doc.setFont('helvetica', 'italic');
  doc.setFontSize(8.5);
  doc.setTextColor(100, 116, 139);
  const discLines = doc.splitTextToSize(
    report.disclaimer ||
      'DecisionVerse recommendations support—rather than replace—human executive judgment and fiduciary responsibility.',
    maxWidth
  );
  doc.text(discLines, margin, y);

  const safeSlug = meetingTitle
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 40);
  doc.save(`decisionverse-report-${safeSlug || 'executive-board'}.pdf`);
}
