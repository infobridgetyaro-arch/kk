import crypto from "crypto";

export interface WidgetPosition {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface SceneWidget {
  id: string;
  position: WidgetPosition;
  visible: boolean;
  zIndex: number;
}

export interface Scene {
  id: string;
  name: string;
  overlayConfig: Record<string, any>;
  widgets: Record<string, SceneWidget>;
  createdAt: number;
}

const scenes = new Map<string, Scene>();

export const LAYOUT_PRESETS = {
  solo:      { name: "Solo",      description: "Host only" },
  interview: { name: "Interview", description: "Host + Guest" },
  split:     { name: "Split",     description: "50/50 layout" },
  podcast:   { name: "Podcast",   description: "Large host + guests" },
  news:      { name: "News",      description: "Anchor + remote guests" },
  grid:      { name: "Grid",      description: "2×2 grid" },
} as const;

export const layoutEngine = {
  createScene(name: string, config: Record<string, any>): Scene {
    const scene: Scene = {
      id: crypto.randomBytes(4).toString("hex"),
      name,
      overlayConfig: config,
      widgets: {},
      createdAt: Date.now(),
    };
    scenes.set(scene.id, scene);
    return scene;
  },

  listScenes(): Scene[] {
    return Array.from(scenes.values()).sort((a, b) => b.createdAt - a.createdAt);
  },

  getScene(id: string): Scene | undefined {
    return scenes.get(id);
  },

  deleteScene(id: string): boolean {
    return scenes.delete(id);
  },

  updateScene(id: string, changes: Partial<Scene>): Scene | null {
    const scene = scenes.get(id);
    if (!scene) return null;
    const updated = { ...scene, ...changes };
    scenes.set(id, updated);
    return updated;
  },
};
