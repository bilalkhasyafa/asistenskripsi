import { ThesisProject } from "../types/thesis.ts";
import { SAMPLE_PROJECTS } from "../data/defaultTemplates.ts";

const STORAGE_KEY = "asisten_dosen_projects_v1";
const ACTIVE_PROJECT_ID_KEY = "asisten_dosen_active_project_id";

export function loadProjects(): ThesisProject[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      // Initialize with sample projects
      localStorage.setItem(STORAGE_KEY, JSON.stringify(SAMPLE_PROJECTS));
      return SAMPLE_PROJECTS;
    }
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length === 0) {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(SAMPLE_PROJECTS));
      return SAMPLE_PROJECTS;
    }
    return parsed;
  } catch (e) {
    console.error("Failed to load projects from localStorage", e);
    return SAMPLE_PROJECTS;
  }
}

export function saveProjects(projects: ThesisProject[]): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(projects));
  } catch (e) {
    console.error("Failed to save projects to localStorage", e);
  }
}

export function getActiveProjectId(): string {
  try {
    const id = localStorage.getItem(ACTIVE_PROJECT_ID_KEY);
    return id || (SAMPLE_PROJECTS[0]?.id ?? "");
  } catch {
    return SAMPLE_PROJECTS[0]?.id ?? "";
  }
}

export function setActiveProjectId(id: string): void {
  try {
    localStorage.setItem(ACTIVE_PROJECT_ID_KEY, id);
  } catch (e) {
    console.error("Failed to set active project id", e);
  }
}

export function saveProject(project: ThesisProject): ThesisProject[] {
  const all = loadProjects();
  const idx = all.findIndex((p) => p.id === project.id);
  const updated = {
    ...project,
    updatedAt: new Date().toISOString(),
  };

  let newProjects: ThesisProject[];
  if (idx >= 0) {
    newProjects = [...all];
    newProjects[idx] = updated;
  } else {
    newProjects = [updated, ...all];
  }

  saveProjects(newProjects);
  return newProjects;
}

export function deleteProject(id: string): ThesisProject[] {
  const all = loadProjects();
  const filtered = all.filter((p) => p.id !== id);
  saveProjects(filtered);
  return filtered;
}

/**
 * Export single project as downloadable .asistenskripsi JSON file
 */
export function exportProjectFile(project: ThesisProject): void {
  const cleanTitle = (project.title || "Skripsi")
    .slice(0, 40)
    .replace(/[^a-zA-Z0-9]/g, "_");
  const filename = `${cleanTitle}_AsistenSkripsi_${Date.now()}.asistenskripsi`;
  const blob = new Blob([JSON.stringify(project, null, 2)], {
    type: "application/json",
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

/**
 * Read imported .asistenskripsi, .asistendosen, or JSON file
 */
export async function importProjectFile(file: File): Promise<ThesisProject> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const text = e.target?.result as string;
        const parsed = JSON.parse(text) as ThesisProject;
        if (!parsed.id || !parsed.title || !parsed.chapters) {
          throw new Error("Format berkas proyek Asisten Skripsi tidak valid.");
        }
        // Assign new ID to avoid conflict
        parsed.id = "imported_" + Date.now();
        parsed.updatedAt = new Date().toISOString();
        resolve(parsed);
      } catch (err) {
        reject(err);
      }
    };
    reader.onerror = () => reject(new Error("Gagal membaca berkas."));
    reader.readAsText(file);
  });
}
