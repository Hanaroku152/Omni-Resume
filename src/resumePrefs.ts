import type {Target} from "./eval/profiles";
import {tones} from "./eval/tone";

type Preferences = Partial<Pick<Target,"stage"|"roles"|"tone">> & {
  mode?: "simple" | "md";
  editorOpen?: boolean;
};
const key = (id:string) => "omni.preferences." + id;

export function resumePrefs(id:string): Preferences {
  const prefs: Preferences = {};
  try {
    const saved = JSON.parse(localStorage.getItem(key(id)) ?? "{}");
    if (saved.mode==="simple" || saved.mode==="md") prefs.mode=saved.mode;
    if (typeof saved.editorOpen==="boolean") prefs.editorOpen=saved.editorOpen;
    if (tones.includes(saved.tone)) prefs.tone=saved.tone;
    if (typeof saved.stage==="string") prefs.stage=saved.stage;
    if (Array.isArray(saved.roles) && saved.roles.length &&
        saved.roles.every((v:unknown)=>typeof v==="string" && v.trim())) prefs.roles=[...new Set<string>(saved.roles)];
  } catch { /* Local preferences are optional. */ }
  return prefs;
}

export function saveResumePrefs(id:string, patch:Preferences | null) {
  try {
    if (!patch) localStorage.removeItem(key(id));
    else {
      const p = {...resumePrefs(id),...patch};
      const {mode,editorOpen,tone,stage,roles}=p;
      localStorage.setItem(key(id),JSON.stringify({mode,editorOpen,tone,stage,roles}));
    }
  } catch { /* Editing must work with storage disabled. */ }
}
