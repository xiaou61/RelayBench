import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";
import { LocalSkill } from "@/lib/types";

const skillRoots = [
  {
    source: "codex" as const,
    sourceLabel: "Codex",
    dir: path.join(os.homedir(), ".codex", "skills"),
  },
  {
    source: "agents" as const,
    sourceLabel: "Agents",
    dir: path.join(os.homedir(), ".agents", "skills"),
  },
];

export async function readLocalSkills() {
  const skillLists = await Promise.all(skillRoots.map(readSkillsFromRoot));
  return skillLists.flat().sort((a, b) => a.name.localeCompare(b.name, "zh-CN"));
}

export async function readLocalSkillById(id: string) {
  const skills = await readLocalSkills();
  return skills.find((skill) => skill.id === id) || null;
}

async function readSkillsFromRoot(root: (typeof skillRoots)[number]) {
  try {
    const entries = await fs.readdir(root.dir, { withFileTypes: true });
    const skills = await Promise.all(
      entries
        .filter((entry) => entry.isDirectory() && !entry.name.startsWith("."))
        .map(async (entry) => {
          const skillFile = path.join(root.dir, entry.name, "SKILL.md");
          try {
            const raw = await fs.readFile(skillFile, "utf8");
            return parseSkillFile(entry.name, skillFile, raw, root.source, root.sourceLabel);
          } catch {
            return null;
          }
        }),
    );
    return skills.filter((skill): skill is LocalSkill => Boolean(skill));
  } catch {
    return [];
  }
}

function parseSkillFile(
  slug: string,
  skillFile: string,
  raw: string,
  source: LocalSkill["source"],
  sourceLabel: string,
) {
  const { frontmatter, body } = splitFrontmatter(raw);
  const headings = body
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.startsWith("#"))
    .map((line) => line.replace(/^#+\s*/, ""))
    .filter(Boolean)
    .slice(0, 4);
  const title = headings[0] || frontmatter.name || slug;
  const description = frontmatter.description || extractFirstParagraph(body) || `${title} skill`;

  return {
    id: `${source}:${slug}`,
    slug,
    name: frontmatter.name || slug,
    description,
    title,
    headings,
    skillFile,
    source,
    sourceLabel,
  } satisfies LocalSkill;
}

function splitFrontmatter(raw: string) {
  if (!raw.startsWith("---")) {
    return {
      frontmatter: {} as Record<string, string>,
      body: raw,
    };
  }

  const end = raw.indexOf("\n---", 3);
  if (end === -1) {
    return {
      frontmatter: {} as Record<string, string>,
      body: raw,
    };
  }

  const frontmatterBlock = raw.slice(3, end).trim();
  const body = raw.slice(end + 4).trim();
  const frontmatter = Object.fromEntries(
    frontmatterBlock
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter((line) => line.includes(":"))
      .map((line) => {
        const separator = line.indexOf(":");
        const key = line.slice(0, separator).trim();
        const value = cleanFrontmatterValue(line.slice(separator + 1).trim());
        return [key, value];
      }),
  );

  return {
    frontmatter,
    body,
  };
}

function extractFirstParagraph(body: string) {
  const sections = body
    .split(/\r?\n\r?\n/)
    .map((section) => section.replace(/^#+\s.*$/gm, "").trim())
    .filter(Boolean);
  return sections[0] || "";
}

function cleanFrontmatterValue(value: string) {
  return value.replace(/^['"]+|['"]+$/g, "");
}
