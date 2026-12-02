import { randomUUID } from "node:crypto";
import path from "node:path";
import { pathToFileURL } from "node:url";
import type { CohortRepository } from "@/lib/data/repository";
import type {
  ExtractedStudentCandidate,
  PdfParseResult,
  PdfType,
  TeamWithStats,
} from "@/types/domain";

interface TextSpan {
  text: string;
  x: number;
  width: number;
}

interface PageLine {
  page: number;
  y: number;
  text: string;
  spans: TextSpan[];
}

const KNOWN_SKILLS = [
  "Python",
  "TypeScript",
  "JavaScript",
  "React",
  "Next.js",
  "Node.js",
  "Tailwind CSS",
  "PostgreSQL",
  "Supabase",
  "SQL",
  "MongoDB",
  "Docker",
  "Kubernetes",
  "AWS",
  "GCP",
  "Azure",
  "Machine Learning",
  "Deep Learning",
  "NLP",
  "LLM",
  "Data Science",
  "Pandas",
  "PyTorch",
  "TensorFlow",
  "FastAPI",
  "Django",
  "Flask",
  "Java",
  "Spring Boot",
  "Go",
  "Rust",
  "C++",
  "Figma",
  "UI/UX",
  "Product Management",
  "Flutter",
  "React Native",
  "GraphQL",
  "Git",
];

let workerConfigured = false;

async function extractPdfLines(buffer: Buffer): Promise<{
  pageCount: number;
  pages: PageLine[][];
}> {
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  if (!workerConfigured) {
    const workerPath = path.join(
      process.cwd(),
      "node_modules",
      "pdfjs-dist",
      "legacy",
      "build",
      "pdf.worker.mjs"
    );
    pdfjs.GlobalWorkerOptions.workerSrc = pathToFileURL(workerPath).href;
    workerConfigured = true;
  }

  const loadingTask = pdfjs.getDocument({
    data: new Uint8Array(buffer),
    useSystemFonts: true,
    verbosity: 0,
  });
  const pdf = await loadingTask.promise;
  const pages: PageLine[][] = [];

  for (let p = 1; p <= pdf.numPages; p++) {
    const page = await pdf.getPage(p);
    const tc = await page.getTextContent();
    const rawItems: Array<{
      str: string;
      x: number;
      y: number;
      width: number;
    }> = [];

    for (const item of tc.items) {
      if (!("str" in item)) continue;
      const text = item.str;
      if (!text || !text.trim()) continue;
      const transform = item.transform as number[];
      rawItems.push({
        str: text,
        x: Number(transform[4] ?? 0),
        y: Number(transform[5] ?? 0),
        width: Number(item.width ?? 0),
      });
    }

    // Group items into horizontal lines (tolerance 3.5pt)
    rawItems.sort((a, b) => b.y - a.y || a.x - b.x);
    const lines: PageLine[] = [];
    for (const item of rawItems) {
      let matchedLine = lines.find((l) => Math.abs(l.y - item.y) <= 3.5);
      if (!matchedLine) {
        matchedLine = { page: p, y: item.y, text: "", spans: [] };
        lines.push(matchedLine);
      }
      matchedLine.spans.push({
        text: item.str,
        x: item.x,
        width: item.width,
      });
    }

    for (const line of lines) {
      line.spans.sort((a, b) => a.x - b.x);
      // Merge closely adjacent spans (< 5pt gap) into single logical cell/phrase
      const merged: TextSpan[] = [];
      for (const span of line.spans) {
        const prev = merged[merged.length - 1];
        if (prev && span.x - (prev.x + prev.width) < 6) {
          const needsSpace =
            span.x - (prev.x + prev.width) > 1.2 &&
            !prev.text.endsWith(" ") &&
            !span.text.startsWith(" ");
          prev.text = `${prev.text}${needsSpace ? " " : ""}${span.text}`;
          prev.width = span.x + span.width - prev.x;
        } else {
          merged.push({ ...span, text: span.text.trim() });
        }
      }
      line.spans = merged.filter((s) => s.text.length > 0);
      line.text = line.spans.map((s) => s.text).join("  ").trim();
    }

    lines.sort((a, b) => b.y - a.y);
    pages.push(lines.filter((l) => l.text.length > 0));
  }

  return { pageCount: pdf.numPages, pages };
}

type CanonicalColumn =
  | "fullName"
  | "email"
  | "phone"
  | "trackOrDomain"
  | "collegeOrOrg"
  | "city"
  | "skills"
  | "preferredTeam"
  | "applyTeamLeader"
  | "bio"
  | "linkedinUrl"
  | "githubUrl"
  | "ignore";

function mapHeaderToColumn(headerText: string): CanonicalColumn {
  const h = headerText.toLowerCase().replace(/[^a-z0-9\s/]/g, " ").trim();
  if (/^(#|s\.?\s*no|sr\.?\s*no|id|no\.?)$/.test(h)) return "ignore";
  if (/(full\s*name|student\s*name|\bname\b)/.test(h)) return "fullName";
  if (/(e-?mail|email\s*address)/.test(h)) return "email";
  if (/(phone|mobile|contact|whatsapp)/.test(h)) return "phone";
  if (/(preferred\s*team|team\s*pref|team\s*choice|\bteam\b)/.test(h))
    return "preferredTeam";
  if (/(team\s*lead|leader|\btl\b|lead\s*interest)/.test(h))
    return "applyTeamLeader";
  if (/(track|domain|specialization|stream|vertical)/.test(h))
    return "trackOrDomain";
  if (/(college|university|institute|school|org|organization|company)/.test(h))
    return "collegeOrOrg";
  if (/(city|location|town|state)/.test(h)) return "city";
  if (/(skill|stack|tech|tools)/.test(h)) return "skills";
  if (/(linkedin)/.test(h)) return "linkedinUrl";
  if (/(github)/.test(h)) return "githubUrl";
  if (/(bio|about|intro|summary|notes)/.test(h)) return "bio";
  return "ignore";
}

function isHeaderLine(line: PageLine): {
  matched: boolean;
  columns: Array<{ field: CanonicalColumn; x: number }>;
} {
  if (line.spans.length < 2) {
    // Also check pipe/tab delimited header
    const parts = line.text.split(/\s*\|\s*|\t/).map((s) => s.trim());
    if (parts.length >= 3) {
      const mapped = parts.map((p, idx) => ({
        field: mapHeaderToColumn(p),
        x: idx * 100,
      }));
      const score = mapped.filter((m) => m.field !== "ignore").length;
      if (score >= 2 && mapped.some((m) => m.field === "email" || m.field === "fullName")) {
        return { matched: true, columns: mapped };
      }
    }
    return { matched: false, columns: [] };
  }

  const cols = line.spans.map((sp) => ({
    field: mapHeaderToColumn(sp.text),
    x: sp.x,
  }));
  const meaningful = cols.filter((c) => c.field !== "ignore");
  const hasEmailOrName = meaningful.some(
    (c) => c.field === "email" || c.field === "fullName"
  );
  // Ensure header line doesn't actually contain an email value
  const containsActualEmail = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/.test(
    line.text
  );
  if (!containsActualEmail && meaningful.length >= 2 && hasEmailOrName) {
    return { matched: true, columns: cols };
  }
  return { matched: false, columns: [] };
}

function detectPdfType(pages: PageLine[][]): PdfType {
  const allLines = pages.flat();
  let headerLines = 0;
  let tabularEmailLines = 0;

  for (const line of allLines) {
    if (isHeaderLine(line).matched) headerLines++;
    if (
      line.spans.length >= 3 &&
      /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/.test(line.text)
    ) {
      tabularEmailLines++;
    }
  }

  if (headerLines >= 1 || tabularEmailLines >= 3) {
    return "structured_roster";
  }
  return "narrative_intro";
}

function parseTeamNumber(raw: string | undefined | null): number | null {
  if (!raw) return null;
  const explicit = raw.match(
    /(?:preferred\s*team|team\s*preference|team\s*choice|team\s*#|team[-\s]*)(\d{1,2})\b/i
  );
  if (explicit) {
    const n = Number(explicit[1]);
    return n >= 1 && n <= 40 ? n : null;
  }
  const pureNum = raw.trim().match(/^0?([1-9]|[1-3]\d|40)$/);
  if (pureNum) {
    const n = Number(pureNum[1]);
    return n >= 1 && n <= 40 ? n : null;
  }
  return null;
}

function parseLeaderBoolean(raw: string | undefined | null): boolean {
  if (!raw) return false;
  const v = raw.trim().toLowerCase();
  if (/^(no|false|0|n|none|na|n\/a)$/.test(v)) return false;
  if (/^(yes|true|1|y|interested|tl|leader|team\s*leader)$/.test(v))
    return true;
  if (/\b(yes|interested|apply|applying|volunteer)\b/.test(v)) return true;
  return false;
}

function parseSkillsList(raw: string | undefined | null): string[] {
  if (!raw) return [];
  return Array.from(
    new Set(
      raw
        .split(/[,;|/•]+/)
        .map((s) => s.trim())
        .filter((s) => s.length >= 2 && s.length <= 40)
    )
  ).slice(0, 12);
}

function extractEmail(text: string): string {
  const m = text.match(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/);
  return m ? m[0].toLowerCase() : "";
}

function extractPhone(text: string): string {
  const m = text.match(/(?:\+?\d{1,3}[\s.-]?)?(?:\(?\d{3,5}\)?[\s.-]?)?\d{3,5}[\s.-]?\d{4,5}/);
  if (!m) return "";
  const digits = m[0].replace(/\D/g, "");
  if (digits.length < 10 || digits.length > 14) return "";
  return m[0].trim();
}

function parseStructuredRoster(
  pages: PageLine[][],
  teamMapByNumber: Map<number, TeamWithStats>
): Omit<
  ExtractedStudentCandidate,
  "duplicateStatus" | "duplicateReason" | "existingStudentId" | "includeInImport"
>[] {
  const candidates: Omit<
    ExtractedStudentCandidate,
    "duplicateStatus" | "duplicateReason" | "existingStudentId" | "includeInImport"
  >[] = [];

  let activeColumns: Array<{ field: CanonicalColumn; x: number }> | null = null;
  let rowCounter = 0;

  for (const pageLines of pages) {
    for (const line of pageLines) {
      if (/^page\s+\d+(\s+of\s+\d+)?$/i.test(line.text)) continue;

      const headerCheck = isHeaderLine(line);
      if (headerCheck.matched) {
        activeColumns = headerCheck.columns;
        continue;
      }

      // Skip document banner titles before any header or email appears
      const hasEmail = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/.test(
        line.text
      );
      if (!activeColumns && !hasEmail) continue;

      const record: Partial<Record<CanonicalColumn, string>> = {};

      if (line.text.includes("|") || line.text.includes("\t")) {
        const parts = line.text.split(/\s*\|\s*|\t/).map((s) => s.trim());
        if (activeColumns && parts.length >= 2) {
          parts.forEach((val, idx) => {
            const col = activeColumns?.[idx];
            if (col && col.field !== "ignore") {
              record[col.field] = record[col.field]
                ? `${record[col.field]} ${val}`.trim()
                : val;
            }
          });
        }
      } else if (activeColumns && activeColumns.length >= 2) {
        // Map each span to nearest header column X-position (midpoint rule)
        const sortedCols = [...activeColumns].sort((a, b) => a.x - b.x);
        for (const span of line.spans) {
          let bestCol = sortedCols[0];
          let bestDist = Math.abs(span.x - bestCol.x);
          for (const col of sortedCols) {
            // Prefer column whose start x is close to or slightly left of span.x
            const dist = Math.abs(span.x - col.x);
            if (dist < bestDist) {
              bestDist = dist;
              bestCol = col;
            }
          }
          if (bestCol.field !== "ignore") {
            record[bestCol.field] = record[bestCol.field]
              ? `${record[bestCol.field]} ${span.text}`.trim()
              : span.text;
          }
        }
      }

      // Fallback extraction from full line if columns missed email/phone/team
      const email = extractEmail(record.email || line.text);
      const phone = record.phone ? extractPhone(record.phone) || record.phone.trim() : extractPhone(line.text);

      // Ignore non-data lines (e.g. footer notes without email and without plausible name)
      const fullNameRaw = (record.fullName || "")
        .replace(/^\d+[\).\s-]+/, "")
        .trim();

      if (!email && !fullNameRaw) continue;
      if (!email && fullNameRaw.split(/\s+/).length > 6) continue;

      rowCounter++;
      const prefNum = parseTeamNumber(record.preferredTeam || line.text);
      const team = prefNum ? teamMapByNumber.get(prefNum) : undefined;
      const skills = parseSkillsList(record.skills);
      const applyTL = parseLeaderBoolean(record.applyTeamLeader);

      const warnings: string[] = [];
      if (!email) warnings.push("Missing or invalid email address");
      if (!fullNameRaw) warnings.push("Missing student name");
      if (record.preferredTeam && !prefNum)
        warnings.push(`Unrecognized preferred team "${record.preferredTeam}" (target Team 01–40)`);

      const confidence: ExtractedStudentCandidate["confidence"] =
        email && fullNameRaw
          ? warnings.length === 0
            ? "high"
            : "medium"
          : "low";

      candidates.push({
        tempId: randomUUID(),
        rowNumber: rowCounter,
        sourcePage: line.page,
        fullName: fullNameRaw || "Unknown Name",
        email,
        phone,
        trackOrDomain: (record.trackOrDomain || "").trim(),
        collegeOrOrg: (record.collegeOrOrg || "").trim(),
        city: (record.city || "").trim(),
        state: "",
        skills,
        nonTechnicalSkills: [],
        fintechInterests: [],
        preferredRole: "",
        experienceLevel: "",
        projectInterests: "",
        bio: (record.bio || "").trim(),
        linkedinUrl: (record.linkedinUrl || "").trim(),
        githubUrl: (record.githubUrl || "").trim(),
        preferredTeamNumber: prefNum,
        preferredTeamId: team?.id ?? null,
        applyTeamLeader: applyTL,
        leaderMotivation: applyTL
          ? "Indicated Team Leader interest in structured roster PDF."
          : "",
        confidence,
        warnings,
        rawSnippet: line.text,
      });
    }
  }

  return candidates;
}

function splitNarrativeBlocks(pages: PageLine[][]): Array<{
  page: number;
  lines: string[];
}> {
  const allLines: Array<{ page: number; text: string }> = [];
  for (const pageLines of pages) {
    for (const l of pageLines) {
      if (/^page\s+\d+(\s+of\s+\d+)?$/i.test(l.text)) continue;
      // Normalize wide double spaces from spans in prose
      const clean = l.spans.map((s) => s.text).join(" ").replace(/\s+/g, " ").trim();
      if (clean) allLines.push({ page: l.page, text: clean });
    }
  }

  // Detect explicit student boundary markers
  const boundaryRe =
    /^(?:[-=_]{3,}|(?:student|profile|candidate|participant)\s*#?\d+\b|\d+\.\s+(?:name\s*:|[A-Z][a-z]+)|(?:full\s*)?name\s*:)/i;

  const blocks: Array<{ page: number; lines: string[] }> = [];
  let current: { page: number; lines: string[] } | null = null;
  let currentHasEmail = false;

  for (let i = 0; i < allLines.length; i++) {
    const item = allLines[i];
    const lineHasEmail = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/.test(
      item.text
    );
    const isBoundary = boundaryRe.test(item.text);
    const isPageBreakNewStudent =
      current && item.page !== current.page && currentHasEmail;

    // Skip top-level document heading before first student
    if (
      !current &&
      /(cohort\s*3|student\s*introduction|participant\s*profiles|roster)/i.test(
        item.text
      ) &&
      !lineHasEmail &&
      !/^name\s*:/i.test(item.text)
    ) {
      continue;
    }

    if (
      !current ||
      (isBoundary && current.lines.length >= 2) ||
      isPageBreakNewStudent ||
      (lineHasEmail && currentHasEmail)
    ) {
      // If splitting on a second email without explicit boundary, pull back 1-2 intro/name lines if they belong to the new student
      if (
        current &&
        lineHasEmail &&
        currentHasEmail &&
        !isBoundary &&
        !isPageBreakNewStudent &&
        current.lines.length >= 3
      ) {
        const prevLine: string = current.lines[current.lines.length - 1];
        const prevLooksLikeNameOrGreeting =
          prevLine.split(/\s+/).length <= 8 &&
          (/\b(hi|hello|hey|i'm|i am|my name is)\b/i.test(prevLine) ||
            /^[A-Z][a-z]+(?:\s+[A-Z][a-z.'-]+){1,3}$/.test(prevLine));
        if (prevLooksLikeNameOrGreeting) {
          current.lines.pop();
          blocks.push(current);
          current = { page: item.page, lines: [prevLine, item.text] };
          currentHasEmail = true;
          continue;
        }
      }

      if (current) blocks.push(current);
      current = { page: item.page, lines: [item.text] };
      currentHasEmail = lineHasEmail;
    } else {
      current.lines.push(item.text);
      if (lineHasEmail) currentHasEmail = true;
    }
  }

  if (current && current.lines.length > 0) {
    blocks.push(current);
  }

  return blocks.filter((b) =>
    b.lines.some((l) => /@/.test(l) || /(name|hi|hello|team|skills)/i.test(l))
  );
}

function extractLabeledField(lines: string[], labels: string[]): string {
  const pattern = new RegExp(
    `^(?:${labels.join("|")})\\s*[:\\-]\\s*(.+)$`,
    "i"
  );
  for (const line of lines) {
    const m = line.match(pattern);
    if (m) return m[1].trim();
  }
  return "";
}

function parseNarrativeIntros(
  pages: PageLine[][],
  teamMapByNumber: Map<number, TeamWithStats>
): Omit<
  ExtractedStudentCandidate,
  "duplicateStatus" | "duplicateReason" | "existingStudentId" | "includeInImport"
>[] {
  const blocks = splitNarrativeBlocks(pages);

  return blocks.map((block, index) => {
    const fullText = block.lines.join("\n");
    const email = extractEmail(fullText);
    const phone = extractPhone(fullText);

    // Full Name extraction
    let fullName = extractLabeledField(block.lines, [
      "full\\s*name",
      "student\\s*name",
      "name",
      "candidate",
    ]);

    if (!fullName) {
      const introMatch = fullText.match(
        /(?:my name is|hi[,!]?\s*i['’]?m|hello[,!]?\s*i['’]?m|hi[,!]?\s*i am|hello[,!]?\s*i am|i am)\s+([A-Z][a-zA-Z.'-]+(?:\s+[A-Z][a-zA-Z.'-]+){1,3})/
      );
      if (introMatch) fullName = introMatch[1].trim();
    }

    if (!fullName) {
      const firstClean = block.lines[0]
        .replace(/^(?:student|profile|candidate)\s*#?\d+\s*[:.-]?\s*/i, "")
        .replace(/^\d+\.\s*/, "")
        .trim();
      if (
        firstClean &&
        !firstClean.includes("@") &&
        firstClean.split(/\s+/).length <= 5
      ) {
        fullName = firstClean;
      }
    }

    // Preferred team (1-40)
    const labeledTeam = extractLabeledField(block.lines, [
      "preferred\\s*team",
      "team\\s*preference",
      "team\\s*choice",
      "team",
    ]);
    let prefNum = parseTeamNumber(labeledTeam);
    if (!prefNum) {
      const proseTeam = fullText.match(
        /(?:prefer(?:red)?\s*(?:to\s*join\s*)?|join(?:ing)?\s*|choice\s*(?:is\s*)?|apply(?:ing)?\s*(?:for|to)\s*)?(?:team\s*[#-]?\s*0?([1-9]|[1-3]\d|40))\b/i
      );
      if (proseTeam) prefNum = Number(proseTeam[1]);
    }
    const team = prefNum ? teamMapByNumber.get(prefNum) : undefined;

    // Team Leader interest
    const labeledTL = extractLabeledField(block.lines, [
      "team\\s*leader(?:\\s*application|\\s*interest)?",
      "leader\\s*interest",
      "apply\\s*(?:as|for)\\s*team\\s*leader",
    ]);
    let applyTL = false;
    if (labeledTL) {
      applyTL = parseLeaderBoolean(labeledTL);
    } else if (
      !/not\s+(?:interested|applying)\s+(?:in|for|as)\s+(?:a\s+)?team\s*leader/i.test(
        fullText
      ) &&
      /(?:apply(?:ing)?\s+(?:as|for|to\s+become)\s+(?:a\s+)?team\s*leader|interested\s+in\s+(?:being|becoming|serving\s+as)\s+(?:a\s+)?team\s*leader|would\s+love\s+to\s+lead\s+(?:a\s+|the\s+)?team|team\s*leader\s*applicant)/i.test(
        fullText
      )
    ) {
      applyTL = true;
    }

    const trackOrDomain =
      extractLabeledField(block.lines, [
        "track",
        "domain",
        "focus\\s*area",
        "interest\\s*area",
      ]) ||
      (fullText.match(
        /\b(Full[\s-]?Stack|AI\s*&\s*ML|Artificial Intelligence|Machine Learning|Data Science|Product Management|UI\/UX|Cloud\s*&\s*DevOps|Backend|Frontend|Cybersecurity)\b/i
      )?.[1] ??
        "");

    const collegeOrOrg =
      extractLabeledField(block.lines, [
        "college",
        "university",
        "institute",
        "organization",
        "school",
      ]) ||
      (fullText.match(
        /(?:student at|studying at|graduated from|based at|from)\s+([A-Z][A-Za-z0-9&.,' -]{3,45}?)(?:\.|,|\sin\s|\n|$)/
      )?.[1]?.trim() ??
        "");

    const city =
      extractLabeledField(block.lines, ["city", "location", "based\\s*in"]) ||
      (fullText.match(
        /(?:based in|located in|living in|from)\s+([A-Z][a-zA-Z]+(?:\s+[A-Z][a-zA-Z]+)?)(?:\.|,|\n|$)/
      )?.[1]?.trim() ??
        "");

    const labeledSkills = extractLabeledField(block.lines, [
      "skills",
      "tech\\s*stack",
      "technologies",
      "tools",
    ]);
    let skills = parseSkillsList(labeledSkills);
    if (skills.length === 0) {
      skills = KNOWN_SKILLS.filter((kw) =>
        new RegExp(`\\b${kw.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i").test(
          fullText
        )
      ).slice(0, 10);
    }

    const linkedinUrl =
      fullText.match(/https?:\/\/(?:www\.)?linkedin\.com\/in\/[^\s,;)]+/i)?.[0] ||
      "";
    const githubUrl =
      fullText.match(/https?:\/\/(?:www\.)?github\.com\/[^\s,;)]+/i)?.[0] || "";

    const labeledBio = extractLabeledField(block.lines, [
      "bio",
      "about",
      "introduction",
      "summary",
    ]);
    const bio = labeledBio || fullText.slice(0, 500);

    const warnings: string[] = [];
    if (!email) warnings.push("No email address found in introduction block");
    if (!fullName) warnings.push("Could not confidently detect student name");
    if (!prefNum) warnings.push("No preferred team (Team 01–40) specified");

    const confidence: ExtractedStudentCandidate["confidence"] =
      email && fullName
        ? warnings.length === 0
          ? "high"
          : "medium"
        : "low";

    const labeledState = extractLabeledField(block.lines, ["state", "region"]);
    const labeledRole = extractLabeledField(block.lines, [
      "preferred\\s*role",
      "role",
    ]);
    const labeledExp = extractLabeledField(block.lines, [
      "experience\\s*level",
      "experience",
    ]);
    const labeledFintech = extractLabeledField(block.lines, [
      "fintech\\s*interests?",
      "insurtech\\s*interests?",
      "interests?",
    ]);
    const labeledNonTech = extractLabeledField(block.lines, [
      "non-?technical\\s*skills",
      "soft\\s*skills",
    ]);
    const labeledProj = extractLabeledField(block.lines, [
      "project\\s*interests?",
      "project\\s*idea",
    ]);

    return {
      tempId: randomUUID(),
      rowNumber: index + 1,
      sourcePage: block.page,
      fullName: fullName || "Unknown Name",
      email,
      phone,
      trackOrDomain,
      collegeOrOrg,
      city,
      state: labeledState,
      skills,
      nonTechnicalSkills: parseSkillsList(labeledNonTech),
      fintechInterests: parseSkillsList(labeledFintech),
      preferredRole: labeledRole,
      experienceLevel: labeledExp,
      projectInterests: labeledProj,
      bio,
      linkedinUrl,
      githubUrl,
      preferredTeamNumber: prefNum,
      preferredTeamId: team?.id ?? null,
      applyTeamLeader: applyTL,
      leaderMotivation: applyTL
        ? "Expressed Team Leader interest in narrative introduction PDF."
        : "",
      confidence,
      warnings,
      rawSnippet: fullText,
    };
  });
}

async function finalizeParseResult(params: {
  fileName: string;
  storagePath: string | null;
  detectedPdfType: PdfType;
  pageCount: number;
  pages: PageLine[][];
  rawCandidates: Omit<
    ExtractedStudentCandidate,
    "duplicateStatus" | "duplicateReason" | "existingStudentId" | "includeInImport"
  >[];
  repo: CohortRepository;
}): Promise<PdfParseResult> {
  const existingEmails = await params.repo.findExistingEmails(
    params.rawCandidates.map((c) => c.email).filter(Boolean)
  );
  const seenInFile = new Set<string>();

  const candidates: ExtractedStudentCandidate[] = params.rawCandidates.map((c) => {
    const normEmail = c.email.trim().toLowerCase();
    let duplicateStatus: ExtractedStudentCandidate["duplicateStatus"] =
      "unique";
    let duplicateReason: string | null = null;
    let existingStudentId: string | null = null;

    if (normEmail) {
      const dbMatch = existingEmails.get(normEmail);
      if (dbMatch) {
        duplicateStatus = "duplicate_existing";
        duplicateReason = `Already registered as "${dbMatch.fullName}" (${dbMatch.approvalStatus.replace("_", " ")})`;
        existingStudentId = dbMatch.id;
      } else if (seenInFile.has(normEmail)) {
        duplicateStatus = "duplicate_in_file";
        duplicateReason = "Duplicate email appears earlier in this upload";
      } else {
        seenInFile.add(normEmail);
      }
    }

    const includeInImport =
      duplicateStatus === "unique" &&
      Boolean(normEmail) &&
      c.fullName !== "Unknown Name";

    return {
      ...c,
      duplicateStatus,
      duplicateReason,
      existingStudentId,
      includeInImport,
    };
  });

  const rawTextPreview = params.pages
    .flat()
    .slice(0, 60)
    .map((l) => `[p${l.page}] ${l.text}`)
    .join("\n");

  return {
    fileName: params.fileName,
    storagePath: params.storagePath,
    detectedPdfType: params.detectedPdfType,
    pageCount: params.pageCount,
    rawTextPreview,
    candidates,
    summary: {
      totalDetected: candidates.length,
      readyToImport: candidates.filter((c) => c.includeInImport).length,
      needsReview: candidates.filter(
        (c) => c.duplicateStatus === "unique" && c.warnings.length > 0
      ).length,
      duplicatesExisting: candidates.filter(
        (c) => c.duplicateStatus === "duplicate_existing"
      ).length,
      duplicatesInFile: candidates.filter(
        (c) => c.duplicateStatus === "duplicate_in_file"
      ).length,
    },
  };
}

export async function parseStudentPdf(params: {
  buffer: Buffer;
  fileName: string;
  storagePath: string | null;
  mode: "auto" | "structured_roster" | "narrative_intro";
  repo: CohortRepository;
}): Promise<PdfParseResult> {
  const { pageCount, pages } = await extractPdfLines(params.buffer);
  const detectedPdfType: PdfType =
    params.mode === "auto" ? detectPdfType(pages) : params.mode;

  const teams = await params.repo.listTeams();
  const teamMapByNumber = new Map<number, TeamWithStats>();
  for (const t of teams) {
    teamMapByNumber.set(t.teamNumber, t);
  }

  const rawCandidates =
    detectedPdfType === "structured_roster"
      ? parseStructuredRoster(pages, teamMapByNumber)
      : parseNarrativeIntros(pages, teamMapByNumber);

  return finalizeParseResult({
    fileName: params.fileName,
    storagePath: params.storagePath,
    detectedPdfType,
    pageCount,
    pages,
    rawCandidates,
    repo: params.repo,
  });
}

export async function parseStudentText(params: {
  text: string;
  fileName?: string;
  mode?: "auto" | "structured_roster" | "narrative_intro";
  repo: CohortRepository;
}): Promise<PdfParseResult> {
  const lines: PageLine[] = params.text
    .split(/\r?\n/)
    .map((raw, idx) => {
      const clean = raw.trim();
      const spans = clean.includes("|")
        ? clean.split(/\s*\|\s*/).map((part, sIdx) => ({
            text: part.trim(),
            x: sIdx * 120,
            width: 100,
          }))
        : clean.includes("\t")
        ? clean.split("\t").map((part, sIdx) => ({
            text: part.trim(),
            x: sIdx * 120,
            width: 100,
          }))
        : [{ text: clean, x: 40, width: 400 }];
      return {
        page: 1,
        y: 800 - idx * 14,
        text: clean,
        spans: spans.filter((s) => s.text.length > 0),
      };
    })
    .filter((l) => l.text.length > 0);

  const pages = [lines];
  const detectedPdfType: PdfType =
    !params.mode || params.mode === "auto" ? detectPdfType(pages) : params.mode;

  const teams = await params.repo.listTeams();
  const teamMapByNumber = new Map<number, TeamWithStats>();
  for (const t of teams) teamMapByNumber.set(t.teamNumber, t);

  const rawCandidates =
    detectedPdfType === "structured_roster"
      ? parseStructuredRoster(pages, teamMapByNumber)
      : parseNarrativeIntros(pages, teamMapByNumber);

  return finalizeParseResult({
    fileName: params.fileName || "pasted-student-introductions.txt",
    storagePath: null,
    detectedPdfType,
    pageCount: 1,
    pages,
    rawCandidates,
    repo: params.repo,
  });
}
