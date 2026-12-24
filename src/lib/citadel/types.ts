/** What the picture of a citadel is drawn from. One tower for each part, one room for each idea, and a join only where the book makes one. */
export interface SceneRoom { nodeId: string; title: string; object: string | null; lamps: { tint: number; lit: "bright" | "dim" | "out" }[]; open: boolean }
export interface SceneTower { topicId: string; title: string; rooms: SceneRoom[] }
export interface SceneCitadel { bookId: string; towers: SceneTower[]; joins: { from: string; to: string }[] }
